import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

const createExpenseSchema = z.object({
  description: z.string().min(1),
  amount: z.number().positive(),
  splitWith: z.array(z.string()).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: groupId } = await params;

  const isMember = await prisma.groupMember.findFirst({
    where: { groupId, userId: session.user.id },
  });
  if (!isMember) return NextResponse.json({ error: "Not a group member" }, { status: 403 });

  try {
    const body = await request.json();
    const { description, amount, splitWith } = createExpenseSchema.parse(body);

    const members = await prisma.groupMember.findMany({
      where: { groupId },
      select: { userId: true },
    });

    const splitUserIds = splitWith ?? members.map((m) => m.userId);
    const splitAmount = +(amount / splitUserIds.length).toFixed(2);

    const expense = await prisma.expense.create({
      data: {
        description,
        amount,
        groupId,
        paidById: session.user.id,
        splits: {
          create: splitUserIds.map((userId) => ({
            userId,
            amount: splitAmount,
          })),
        },
      },
      include: {
        paidBy: true,
        splits: { include: { user: true } },
      },
    });

    return NextResponse.json(expense, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
