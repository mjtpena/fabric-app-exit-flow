import type { DemoScript } from '@x10/shared/demo';

export const script: DemoScript = {
  title: 'Exit Flow: venue capacity, door count & evacuation drill',
  persona: 'demo-manager',
  scenes: [
    {
      id: 'hook',
      say: [
        'Winter receptions fill fast, and a venue licence number alone never tells you if the room can empty in time.',
        'Exit Flow calculates real capacity from floor area, licence, and hydraulic exit flow, then tracks live door counts.',
      ],
      async run(h) {
        await h.goto('/', 'demo-manager');
        await h.pause(1800);
      },
    },
    {
      id: 'today-focus',
      say: [
        'Tonight at Harbour Winter Pavilion, Today flags a blocked fire door immediately.',
        'Clicking that item focuses West Fire Door on the floor plan, where stacked banquet chairs cut egress capacity below the licence.',
      ],
      async run(h) {
        await h.click(h.page.getByRole('button', { name: /West Fire Door blocked/ }));
        await h.pause(1800);
      },
    },
    {
      id: 'lenses-and-drill',
      say: [
        'Switching to the Egress time lens shows the hydraulic load across every remaining exit.',
        'Pressing Run drill removes the largest double doors and streams the crowd toward the remaining exits with a live clear-time stopwatch.',
      ],
      async run(h) {
        await h.click(h.page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Egress/ }));
        await h.click(h.page.getByTestId('stage-drill-toggle'));
        await h.pause(2400);
        await h.click(h.page.getByTestId('stage-drill-toggle'));
      },
    },
    {
      id: 'walk-exits-clear',
      say: [
        'Now we switch to the Fire Warden and open Walk Exits to inspect the perimeter.',
        'Clearing the stacked chairs from West Fire Door raises egress capacity above the licence and drops the drill clear time right away.',
      ],
      async run(h) {
        await h.goto('/walk', 'demo-warden');
        await h.pause(900);
        await h.click(h.page.getByTestId('clear-blockage-btn'));
        await h.pause(1800);
      },
    },
    {
      id: 'view-as-door-staff',
      say: [
        'Back on the floor plan, View as Door Staff strips away the complexity so door teams see only the live headcount and clicker.',
        'At ninety percent occupancy a warning appears, and at one hundred percent a hold-entry banner enforces one in, one out.',
      ],
      async run(h) {
        await h.goto('/', 'demo-door');
        await h.pause(1400);
        await h.click(h.page.getByRole('button', { name: /In \+1/ }));
        await h.pause(1400);
      },
    },
    {
      id: 'capacity-card',
      say: [
        'Finally, the Capacity Card gives the venue a printable sign with the exact same binding limit shown in Today.',
        'Real capacity, live counts, and verified exit checks in one Fabric app.',
      ],
      async run(h) {
        await h.goto('/card', 'demo-manager');
        await h.pause(2000);
      },
    },
  ],
};
