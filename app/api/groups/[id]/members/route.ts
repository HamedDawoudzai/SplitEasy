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

  const { id } = await params;
  const { email } = await request.json();

  const isMember = await prisma.groupMember.findFirst({
    where: { groupId: id, userId: session.user.id },
  });
  if (!isMember) return NextResponse.json({ error: "Not a group member" }, { status: 403 });

  const userToAdd = await prisma.user.findUnique({ where: { email } });
  if (!userToAdd) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const member = await prisma.groupMember.create({
    data: { groupId: id, userId: userToAdd.id },
    include: { user: true },
  });

  return NextResponse.json(member, { status: 201 });
}
