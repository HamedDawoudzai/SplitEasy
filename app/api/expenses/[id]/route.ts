import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const expense = await prisma.expense.findFirst({
    where: { id, paidById: session.user.id },
  });

  if (!expense) return NextResponse.json({ error: "Not found or not authorized" }, { status: 404 });

  await prisma.expense.delete({ where: { id } });
  return NextResponse.json({ success: true });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json();

  const expense = await prisma.expense.findFirst({
    where: {
      id,
      group: { members: { some: { userId: session.user.id } } },
    },
  });

  if (!expense) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (body.settleAll) {
    await prisma.expenseSplit.updateMany({
      where: { expenseId: id },
      data: { settled: true },
    });
  }

  if (body.settleSplit) {
    await prisma.expenseSplit.updateMany({
      where: { expenseId: id, userId: session.user.id },
      data: { settled: true },
    });
  }

  return NextResponse.json({ success: true });
}
