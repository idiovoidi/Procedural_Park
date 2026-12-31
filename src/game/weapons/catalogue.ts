import type { WeaponId } from '@core/constants/weapon-config'

/** What each weapon is called for the player: on its slot, and in the rack. */
export interface WeaponWords {
  label: string
  about: string
  /** Its good side and its catch, for the rack. */
  good: string
  catch: string
  /** The inside of a 24 by 24 drawing, in the style of ui/kit's icons. */
  drawing: string
}

export const WORDS: Record<WeaponId, WeaponWords> = {
  spear: {
    label: 'Spear',
    about: 'Thrust. Hold and let go to throw',
    good: 'Quiet, and costs nothing. Thrust as a creature charges and you stop it in its tracks.',
    catch: 'You have to get close, and fetch it after a throw.',
    drawing:
      '<path d="M3 21 15.5 8.5"/><path d="M14 7c.6-2.6 3.2-4.4 7-4-.4 3.8-1.4 6.4-4 7z"/><path d="m12.5 9 2.5 2.5"/><path d="m10.5 13.5-.5 3 2.5-1"/>',
  },
  bow: {
    label: 'Bow',
    about: 'Hold to draw, let go to shoot',
    good: 'Silent and far. An arrow it never saw coming hits hardest.',
    catch: 'Ten arrows. Pick them up again.',
    drawing:
      '<path d="M7 3c8 .5 13.5 6 14 14"/><path d="M7 3v3l11 11h3"/><path d="M3 21 14.5 9.5"/><path d="M11 9h4v4"/><path d="M3 17.5V21h3.5"/>',
  },
  thumper: {
    label: 'Thumper',
    about: 'One big blast, close up',
    good: 'Up close it knocks a creature back and winds it.',
    catch: 'Slow to load, weak from afar, and heard by everything around. 3 coins a shot.',
    drawing:
      '<path d="M21.5 3.5v8L11 10.5 9.5 9.5l.5-4z"/><path d="M9.5 9.5 7 10l-4.5 6.5L5 20l4.5-6.5L13 13v-2.3"/><path d="M8 5l2 .8"/>',
  },
  rifle: {
    label: 'Rifle',
    about: 'Hold to keep firing',
    good: 'Quick and exact. Enough sparks stun a creature where it stands.',
    catch: 'Light hits, and it has to cool down after ten.',
    drawing:
      '<path d="M22 6H10v4h5"/><path d="M10 7 7.5 8 2 13.5l2.5 4L9 13l1.5-3"/><path d="M12 10v3h-2"/><path d="m18.5 11-2 3.5h3l-2 3.5"/>',
  },
}
