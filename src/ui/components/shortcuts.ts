/**
 * Help: how the game goes, and every key, grouped by what the player is doing.
 */

import { Dialog, el, keyCap } from '../kit'

type Keys = ReadonlyArray<readonly [keys: string, does: string]>

const GROUPS: ReadonlyArray<readonly [title: string, keys: Keys]> = [
  [
    'Getting about',
    [
      ['W A S D', 'Walk'],
      ['Shift', 'Run'],
      ['Space', 'Jump'],
      ['Mouse', 'Look around (click the view first, Esc to let go)'],
      ['C', 'Get on or off the park train'],
      ['Tab', 'Park map'],
      ['N', 'Time of day'],
    ],
  ],
  [
    'Creatures',
    [
      ['B', 'Food bag: pick what to feed'],
      ['F', 'Feed the nearest creature'],
      ['L', 'Drop bait'],
      ['Y', 'Catching kit: crate, net, darts and weapons'],
      ['X', "Stats of the creature you're looking at"],
      ['T', 'Take a photo'],
      ['Q', "Collect from the pen you're facing, or from all"],
      ['6', "Fill the pen's troughs from your bag"],
      ['E', 'Save a creature card'],
    ],
  ],
  [
    'With the kit out',
    [
      ['Click or Y', 'Throw, or shoot'],
      ['1 2 3', 'Crate, net, dart (also Q or the wheel)'],
      ['4 5 6 7', 'Spear, bow, thumper, spark rifle'],
      ['8', 'Weapon rack: buy and choose'],
      ['F', 'Send your own creature in, or call it back'],
      ['9', 'Bring another of your creatures'],
      ['Right-click', 'Put it away'],
    ],
  ],
  [
    'Building',
    [
      ['J', 'Start or finish building'],
      ['Click', 'Place a piece'],
      ['Drag', 'Fence a whole pen, or cover an area'],
      ['Right-click', 'Remove a piece'],
      ['1 – 7', 'Pick a piece'],
      ['Shift 1 – 6', 'Switch tab'],
      ['X', 'Remove tool'],
      ['Ctrl Z', 'Undo'],
      ['Ctrl Y', 'Redo'],
      ['C', 'From above, or on foot'],
      ['Q E', 'Turn the view from above'],
      ['Wheel', 'Zoom from above, change piece on foot'],
    ],
  ],
  [
    'Menus',
    [
      ['U', 'Market'],
      ['O', 'Food shop'],
      ['Z', 'Breeding den'],
      ['K', 'Ranch book'],
      ['1', 'Contracts'],
      ['2', 'Employees'],
      ['3', 'Travel'],
      ['E', 'Use a globe or the shop counter'],
      ['4', 'Friends'],
      ['5', 'Arena'],
      ['G', 'Photos'],
      ['I', 'Your profile'],
      ['M', 'Play online'],
      ['Esc', 'Settings, or close a menu'],
    ],
  ],
  [
    'Train',
    [
      ['P', 'Pause'],
      ['R', 'Back to the start'],
      ['+ −', 'Faster, slower'],
    ],
  ],
  [
    'Extras',
    [
      ['0', 'Sound on or off'],
      ['F5', 'Quick save'],
      ['F9', 'Quick load'],
      ['V', 'Retro filter on or off'],
      ['[ ]', 'Retro filter brightness'],
      ['{ }', 'Retro filter strength'],
      [';', 'Record a video'],
      ['F3', 'Frame rate and other figures'],
    ],
  ],
]

export class Shortcuts extends Dialog {
  constructor() {
    super({ id: 'shortcuts-panel', title: 'Help and keys', icon: 'help', size: 'wide' })
  }

  protected override onOpen(): void {
    if (this.body.childElementCount > 0) return
    const columns = el('div', 'key-groups')
    for (const [title, keys] of GROUPS) {
      const group = el('section')
      group.append(el('h3', undefined, title))
      const list = el('dl')
      for (const [key, does] of keys) {
        const term = el('dt')
        term.append(keyCap(key))
        list.append(term, el('dd', undefined, does))
      }
      group.append(list)
      columns.append(group)
    }
    this.body.append(columns)
  }
}
