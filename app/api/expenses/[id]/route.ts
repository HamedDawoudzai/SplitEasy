import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { z } from "zod";
import { prisma } from "@/lib/db";

// Settlement model (current baseline): each split carries a boolean `settled`
// flag. A participant can mark their own share as paid; only the payer of the
// expense (the creditor) can mark every share as settled. Partial payments and
// an auditable settlement ledger are future work (ROADMAP.md).
const settleSchema = z
  .object({
    settleSplit: z.boolean().optional(),
    settleAll: z.boolean().optional(),
  })
  .refine((b) => b.settleSplit || b.settleAll, "Nothing to update");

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

  // Deleting an expense after someone has paid their share would silently
  // discard a completed repayment, so it is refused.
  const settledShares = await prisma.expenseSplit.count({
    where: { expenseId: id, settled: true, userId: { not: session.user.id } },
  });
  if (settledShares > 0) {
    return NextResponse.json(
      { error: "Cannot delete an expense that has settled shares" },
      { status: 409 }
    );
  }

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

  let body: z.infer<typeof settleSchema>;
  try {
    body = settleSchema.parse(await request.json());
  } catch (error) {
    const message = error instanceof z.ZodError ? error.issues[0].message : "Invalid JSON body";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const expense = await prisma.expense.findFirst({
    where: {
      id,
      group: { members: { some: { userId: session.user.id } } },
    },
  });

  if (!expense) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (body.settleAll) {
    if (expense.paidById !== session.user.id) {
      return NextResponse.json(
        { error: "Only the payer can mark every share as settled" },
        { status: 403 }
      );
    }
    await prisma.expenseSplit.updateMany({
      where: { expenseId: id },
      data: { settled: true },
    });
  }

  if (body.settleSplit) {
    const result = await prisma.expenseSplit.updateMany({
      where: { expenseId: id, userId: session.user.id },
      data: { settled: true },
    });
    if (result.count === 0) {
      return NextResponse.json({ error: "You have no share in this expense" }, { status: 400 });
    }
  }

  return NextResponse.json({ success: true });
}
