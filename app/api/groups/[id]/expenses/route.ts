import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: groupId } = await params;
  const { description, amount } = await request.json();

  const members = await prisma.groupMember.findMany({
    where: { groupId },
    select: { userId: true },
  });

  const splitAmount = amount / members.length;

  const expense = await prisma.expense.create({
    data: {
      description,
      amount,
      groupId,
      paidById: session.user.id,
      splits: {
        create: members.map((m) => ({ userId: m.userId, amount: splitAmount })),
      },
    },
    include: { paidBy: true, splits: { include: { user: true } } },
  });

  return NextResponse.json(expense, { status: 201 });
}
