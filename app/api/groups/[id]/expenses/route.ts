import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { MAX_EXPENSE_CENTS, allocateEvenly, fromCents, hasAtMostTwoDecimals, toCents } from "@/lib/money";

const createExpenseSchema = z.object({
  description: z.string().trim().min(1).max(200),
  amount: z
    .number()
    .positive()
    .refine(hasAtMostTwoDecimals, "Amount can have at most two decimal places")
    .refine((a) => toCents(a) <= MAX_EXPENSE_CENTS, "Amount is too large"),
  splitWith: z.array(z.string().min(1)).min(1, "Select at least one participant").optional(),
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
      orderBy: { joinedAt: "asc" },
    });
    const memberIds = new Set(members.map((m) => m.userId));

    const splitUserIds = splitWith ? [...new Set(splitWith)] : members.map((m) => m.userId);
    if (splitUserIds.some((userId) => !memberIds.has(userId))) {
      return NextResponse.json(
        { error: "Expenses can only be split between group members" },
        { status: 400 }
      );
    }

    // Integer-cent allocation: shares differ by at most one cent and always
    // add up to the expense total.
    const amountCents = toCents(amount);
    const shares = allocateEvenly(amountCents, splitUserIds.length);

    const expense = await prisma.expense.create({
      data: {
        description,
        amount: fromCents(amountCents),
        groupId,
        paidById: session.user.id,
        splits: {
          create: splitUserIds.map((userId, i) => ({
            userId,
            amount: fromCents(shares[i]),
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
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
