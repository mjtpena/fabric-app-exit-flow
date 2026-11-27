import { date, entity, int, role, set, text, uuid } from '@microsoft/rayfin-core';

export type TapDir = 'in' | 'out';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.tapperSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.tapperSub),
  exclude: ['tapperSub', 'hallId'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.tapperSub) })
export class Tap {
  @uuid() id!: string;
  @uuid() hallId!: string;
  @date() at!: Date;
  @set('in', 'out') dir!: TapDir;
  @int() count!: number;
  @text({ max: 20 }) gate!: string;
  @text({ max: 64 }) tapperSub!: string;
  @text({ max: 100 }) tapperName!: string;
}
