import { decimal, entity, int, role, set, text, uuid } from '@microsoft/rayfin-core';

export type ExitKind = 'door' | 'double-door' | 'roller' | 'stair';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.ownerSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.ownerSub),
  exclude: ['ownerSub', 'hallId'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.ownerSub) })
export class Exit {
  @uuid() id!: string;
  @uuid() hallId!: string;
  @text({ max: 64 }) ownerSub!: string;
  @text({ min: 3, max: 30 }) label!: string;
  @int() widthMm!: number;
  @set('door', 'double-door', 'roller', 'stair') kind!: ExitKind;
  @int() bearing!: number;
  @decimal() travelM!: number;
  @text({ max: 60, optional: true }) blockedBy?: string;
}
