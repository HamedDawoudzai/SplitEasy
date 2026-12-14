import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { calculateBalancesCents } from "@/lib/balance";

const addMemberSchema = z.object({
  email: z.string().email(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const isMember = await prisma.groupMember.findFirst({
    where: { groupId: id, userId: session.user.id },
  });
  if (!isMember) return NextResponse.json({ error: "Not a group member" }, { status: 403 });

  try {
    const body = await request.json();
    const { email } = addMemberSchema.parse(body);

    const userToAdd = await prisma.user.findUnique({ where: { email } });
    if (!userToAdd) return NextResponse.json({ error: "User not found" }, { status: 404 });

    const alreadyMember = await prisma.groupMember.findFirst({
      where: { groupId: id, userId: userToAdd.id },
    });
    if (alreadyMember) {
      return NextResponse.json({ error: "User is already a member" }, { status: 400 });
    }

    const member = await prisma.groupMember.create({
      data: { groupId: id, userId: userToAdd.id },
      include: { user: true },
    });

    return NextResponse.json(member, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get("userId");

  if (!userId) return NextResponse.json({ error: "userId required" }, { status: 400 });

  const group = await prisma.group.findFirst({ where: { id } });
  if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });

  if (userId !== session.user.id && group.createdById !== session.user.id) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const expenses = await prisma.expense.findMany({
    where: { groupId: id },
    select: { paidById: true, splits: { select: { userId: true, amount: true, settled: true } } },
  });
  if ((calculateBalancesCents(expenses)[userId] ?? 0) !== 0) {
    return NextResponse.json(
      { error: "Member still has an outstanding balance in this group" },
      { status: 409 }
    );
  }

  await prisma.groupMember.deleteMany({ where: { groupId: id, userId } });
  return NextResponse.json({ success: true });
}
