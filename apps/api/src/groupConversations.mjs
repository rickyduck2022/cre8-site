import { randomUUID } from "node:crypto";

export const groupMemberLimit = 20;
export const groupMember = (group, userId) => group?.members.find((member) => member.userId === userId);
const failure = (error, status = 400) => ({ error, status });
const nameValue = (value) => typeof value === "string" ? value.trim() : "";

export function groupSummary(data, group, user) {
  const member = groupMember(group, user.id);
  if (!member) return null;
  const profile = (userId) => {
    const person = data.users.find((item) => item.id === userId);
    return { userId, displayName: person.displayName, username: person.username, avatarUrl: person.avatarUrl, aListApproved: person.aListApproved === true };
  };
  return {
    id: group.id, name: group.name, creatorId: group.creatorId, archived: group.archived,
    members: group.members.map((entry) => profile(entry.userId)),
    invitations: group.creatorId === user.id ? group.invitations.map((invite) => ({ ...invite, ...profile(invite.userId) })) : [],
    unread: group.messages.filter((message) => message.senderId !== user.id && message.sequence > member.readSequence).length,
  };
}

export function prepareGroup(data, user, input) {
  const name = nameValue(input.name);
  if (!name || name.length > 80) return failure("Group name must contain between 1 and 80 characters.");
  if (!Array.isArray(input.userIds) || input.userIds.length < 2 || input.userIds.length >= groupMemberLimit
    || input.userIds.some((id) => typeof id !== "string") || new Set(input.userIds).size !== input.userIds.length) {
    return failure("Choose between 2 and 19 different friends.");
  }
  if (input.userIds.some((id) => !data.users.some((person) => person.id === id)
    || !data.friendships.some((friend) => friend.ownerId === user.id && friend.friendUserId === id) || id === user.id)) {
    return failure("Only your existing friends can be invited.");
  }
  const group = {
    id: randomUUID(), name, creatorId: user.id, archived: false, createdAt: new Date().toISOString(),
    members: [{ userId: user.id, readSequence: 0 }],
    invitations: input.userIds.map((userId) => ({ id: randomUUID(), userId })),
    messages: [], nextSequence: 1,
  };
  return { group, affected: [user.id, ...input.userIds] };
}

export function createGroup(data, user, input) {
  const result = prepareGroup(data, user, input);
  if (result.group) data.groupConversations.push(result.group);
  return result;
}

export function changeGroup(data, group, user, action, input = {}) {
  if (!group) return failure("Group not found.", 404);
  const member = groupMember(group, user.id);
  if (action === "accept" || action === "decline") {
    const invitation = group.invitations.find((invite) => invite.id === input.invitationId && invite.userId === user.id);
    if (!invitation || group.archived) return failure("Invitation is no longer available.", 404);
    group.invitations = group.invitations.filter((invite) => invite !== invitation);
    if (action === "accept") group.members.push({ userId: user.id, readSequence: 0 });
    return { affected: [group.creatorId, user.id, ...group.members.map((entry) => entry.userId)] };
  }
  if (!member) return failure("Group not found.", 404);
  const affected = [...group.members.map((entry) => entry.userId), ...group.invitations.map((entry) => entry.userId)];
  if (action === "leave" && user.id !== group.creatorId) {
    group.members = group.members.filter((entry) => entry !== member);
    return { affected };
  }
  if (action === "read") {
    member.readSequence = group.nextSequence - 1;
    return { affected: [user.id] };
  }
  if (group.archived) return failure("This group is archived and read-only.", 409);
  if (user.id !== group.creatorId) return failure("Only the creator can manage this group.", 403);
  if (action === "leave") {
    if (input.confirm !== true) return failure("Confirm archiving this group for everyone.", 409);
    group.archived = true;
    group.invitations = [];
  } else if (action === "rename") {
    const name = nameValue(input.name);
    if (!name || name.length > 80) return failure("Group name must contain between 1 and 80 characters.");
    group.name = name;
  } else if (action === "invite") {
    if (group.members.length + group.invitations.length >= groupMemberLimit) return failure("Groups are limited to 20 people including pending invitations.", 409);
    if (groupMember(group, input.userId) || group.invitations.some((invite) => invite.userId === input.userId)) return failure("This person has already joined or been invited.", 409);
    if (!data.users.some((person) => person.id === input.userId)
      || !data.friendships.some((friend) => friend.ownerId === user.id && friend.friendUserId === input.userId)) return failure("Only your existing friends can be invited.");
    group.invitations.push({ id: randomUUID(), userId: input.userId });
    affected.push(input.userId);
  } else if (action === "cancel") {
    const invite = group.invitations.find((entry) => entry.id === input.invitationId);
    if (!invite) return failure("Invitation not found.", 404);
    group.invitations = group.invitations.filter((entry) => entry !== invite);
  } else if (action === "remove") {
    if (input.userId === group.creatorId) return failure("Use Close group to archive this group.");
    if (!groupMember(group, input.userId)) return failure("Member not found.", 404);
    group.members = group.members.filter((entry) => entry.userId !== input.userId);
  } else return failure("Unknown group action.");
  return { affected };
}
