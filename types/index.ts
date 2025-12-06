import type { User, Group, GroupMember, Expense, ExpenseSplit } from "@prisma/client";

export type { User, Group, GroupMember, Expense, ExpenseSplit };

export type GroupWithMembers = Group & {
  members: (GroupMember & { user: User })[];
  expenses: (Expense & { splits: ExpenseSplit[] })[];
};

export type ExpenseWithSplits = Expense & {
  splits: (ExpenseSplit & { user: User })[];
  paidBy: User;
};
// Group with stats
export type GroupWithStats = Group & {
  members: (GroupMember & { user: User })[];
  _count: { expenses: number };
};
