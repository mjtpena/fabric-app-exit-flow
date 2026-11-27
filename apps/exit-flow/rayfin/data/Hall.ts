import { date, decimal, entity, int, role, set, text, uuid } from '@microsoft/rayfin-core';

export type HallUse = 'reception' | 'banquet' | 'theatre' | 'dance';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.ownerSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.ownerSub),
  exclude: ['ownerSub'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.ownerSub) })
export class Hall {
  @uuid() id!: string;
  @text({ min: 3, max: 60 }) hallName!: string;
  @decimal() areaM2!: number;
  @set('reception', 'banquet', 'theatre', 'dance') use!: HallUse;
  @int() licenceMax!: number;
  @int() staffOnSite!: number;
  @int() rsvpYes!: number;
  @date() startsAt!: Date;
  @text({ max: 64 }) ownerSub!: string;
  @text({ max: 100 }) ownerName!: string;
}
