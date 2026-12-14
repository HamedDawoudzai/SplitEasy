import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { calculateBalancesCents } from "@/lib/balance";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const group = await prisma.group.findFirst({
    where: {
      id,
      members: { some: { userId: session.user.id } },
    },
    include: {
      members: { include: { user: true } },
      expenses: {
        include: {
          paidBy: true,
          splits: { include: { user: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!group) return NextResponse.json({ error: "Group not found" }, { status: 404 });

  return NextResponse.json(group);
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const group = await prisma.group.findFirst({
    where: { id, createdById: session.user.id },
  });

  if (!group) return NextResponse.json({ error: "Not found or not authorized" }, { status: 404 });

  const expenses = await prisma.expense.findMany({
    where: { groupId: id },
    select: { paidById: true, splits: { select: { userId: true, amount: true, settled: true } } },
  });
  if (Object.values(calculateBalancesCents(expenses)).some((c) => c !== 0)) {
    return NextResponse.json(
      { error: "Group still has outstanding balances" },
      { status: 409 }
    );
  }

  // Memberships, expenses and their splits are removed by the cascading
  // relations declared in prisma/schema.prisma.
  await prisma.group.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
