// Preloaded only by the isolated Playwright web server. All writes are unavailable.
const board = { id: "board", congressusUserId: "demo-board", role: "BOARD", name: "Testbestuurder", active: true };
const members = Array.from({ length: 17 }, (_, i) => ({
  id: `member-${i + 1}`, congressusUserId: `demo-member-${i + 1}`, congressusMemberId: i + 1,
  name: `Testlid ${String(i + 1).padStart(2, "0")}`, memberNumber: `RT-${i + 1}`, active: true, role: "MEMBER",
}));
function participation(member, id, status = "approved", tickets = []) {
  return { id: `p-${id}`, congressusParticipationId: id, congressusMemberId: member.congressusMemberId, memberName: member.name, memberNumber: member.memberNumber, status, tickets };
}
function scan(member, participationId, extra = {}) {
  return { id: `c-${member.id}-${participationId}`, member, scanner: board, participationId, checkedInAt: new Date(), method: "CAMERA", syncStatus: "SYNCED", exception: false, ...extra };
}
function event(id, name, mode, participations = [], checkIns = [], closedAt = null) {
  return { id: `e-${id}`, congressusEventId: id, name, startsAt: new Date(Date.now() - 60_000), endsAt: new Date(Date.now() + 3_600_000), location: "Testlocatie", participationMode: mode, participations, checkIns, closedAt };
}
const events = [
  event(42, "Schaatsen test", "single", [
    ...members.slice(0, 16).map((member, i) => participation(member, i + 1)),
    participation(members[0], 201, "unsubscribed"), participation(members[1], 202, "unsubscribed"),
  ], [
    ...members.slice(0, 12).map((member, i) => scan(member, i + 1)),
    scan(members[16], 900), scan(members[13], null, { exception: true, syncStatus: "NOT_APPLICABLE", reason: "Testreden" }),
  ]),
  event(43, "Onbekende deelnamevorm test", "unknown"),
  event(44, "Afgesloten test", "single", [], [], new Date()),
  event(45, "Tickets test", "ticketing", [
    participation(members[0], 301, "approved", [{ id: 501 }]),
    participation(members[0], 302),
    participation(members[1], 303),
  ], [scan(members[0], 301, { ticketId: 501 }), scan(members[1], null)]),
];

globalThis.prisma = {
  user: {
    findUnique: async ({ where }) => [board, ...members].find(user => user.id === where.id || user.congressusUserId === where.congressusUserId) ?? null,
    findMany: async () => members,
  },
  eventCache: {
    findMany: async () => events,
    findUnique: async ({ where }) => events.find(item => item.congressusEventId === where.congressusEventId) ?? null,
  },
};
