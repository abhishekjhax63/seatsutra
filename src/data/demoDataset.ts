import type {
  ConstraintRule,
  Family,
  Guest,
  RsvpPayload,
  SeatingState,
  Table,
  VenueProp,
  ZoneType,
} from '../types/seating';

/** Deterministic mulberry32 PRNG */
function createRng(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FAMILY_NAMES: string[] = [
  'Sharma', 'Verma', 'Kapoor', 'Iyer', 'Patel', 'Nair',
  'Deshmukh', 'Banerjee', 'Kulkarni', 'Malhotra', 'Reddy', 'Joshi',
  'Mehta', 'Gupta', 'Singhania', 'Chatterjee', 'Rao', 'Bhatia',
  'Arora', 'Chopra', 'Menon', 'Agarwal', 'Saxena', 'Tiwari',
  'Pandey', 'Dubey', 'Khanna', 'Sethi', 'Jain', 'Mittal',
  'Gowda', 'Pillai', 'Krishnan', 'Hegde', 'Mukherjee', 'Ghosh',
  'Bose', 'Sen', 'Das', 'Roy', 'Dutta', 'Sinha',
  'Thakur', 'Chauhan', 'Yadav', 'Srivastava', 'Tripathi', 'Bhargava',
];

const FIRST_NAMES_MALE = [
  'Aarav', 'Rohan', 'Vikram', 'Siddharth', 'Anirudh', 'Karthik', 'Nikhil',
  'Pranav', 'Arjun', 'Raghav', 'Dev', 'Kabir', 'Manish', 'Deepak', 'Suresh',
  'Ramesh', 'Ashok', 'Harish', 'Sanjay', 'Vijay', 'Mohan', 'Rakesh', 'Prakash',
  'Vivek', 'Gaurav', 'Pankaj', 'Amit', 'Sumit', 'Rahul', 'Kunal', 'Varun',
  'Tarun', 'Aditya', 'Yash', 'Neeraj', 'Alok', 'Sandeep', 'Mahesh', 'Girish',
];

const FIRST_NAMES_FEMALE = [
  'Ananya', 'Priya', 'Kavya', 'Meera', 'Riya', 'Neha', 'Pooja', 'Shreya',
  'Diya', 'Aisha', 'Nandini', 'Sunita', 'Anita', 'Rekha', 'Savitri', 'Lakshmi',
  'Geeta', 'Shashi', 'Kamlesh', 'Usha', 'Suman', 'Vandana', 'Renu', 'Nisha',
  'Swati', 'Divya', 'Sneha', 'Tanya', 'Aditi', 'Isha', 'Radha', 'Kiran',
  'Smita', 'Archana', 'Bhavna', 'Pallavi', 'Roshni', 'Vidya', 'Padma', 'Uma',
];

const ELDERLY_MALE = [
  'Rajendra', 'Harbhajan', 'Govind', 'Omprakash', 'Jagdish', 'Satish',
  'Brijmohan', 'Devendra', 'Subhash', 'Kailash', 'Rameshwar', 'Shyam',
];

const ELDERLY_FEMALE = [
  'Savitri', 'Kanta', 'Shakuntala', 'Pushpa', 'Sarla', 'Sudha',
  'Vimala', 'Indira', 'Sushila', 'Kamala', 'Nirmala', 'Shanti',
];

const CHILD_NAMES = [
  'Reyansh', 'Vihaan', 'Aanya', 'Myra', 'Advait', 'Saanvi', 'Atharv', 'Kiara',
  'Kabir', 'Pari', 'Vivaan', 'Anvi', 'Ishaan', 'Zoya', 'Arnav', 'Sara',
];

const FAMILY_PALETTE = [
  '#A6FF36', '#60A5FA', '#F59E0B', '#E879F9', '#2DD4BF', '#FB923C',
  '#818CF8', '#4ADE80', '#F472B6', '#38BDF8', '#FACC15', '#C084FC',
];

export const UNCLE_SHARMA_ID = 'g-uncle-sharma';
export const UNCLE_VERMA_ID = 'g-uncle-verma';
export const RESERVE_TABLE_A_ID = 'table-41';
export const RESERVE_TABLE_B_ID = 'table-42';

export const HALL_BOUNDS = {
  width: 54,
  depth: 38,
  stageZ: -15.2,
  entranceZ: 17.6,
};

export function createVenueProps(): VenueProp[] {
  return [
    { id: 'stage-main', kind: 'stage', x: 0, z: -15.2, label: 'Mandap & Stage' },
    { id: 'door-main', kind: 'door', x: 0, z: 18.2, label: 'Main Entrance' },
    { id: 'door-west', kind: 'door', x: -26.2, z: 7.0, rotation: Math.PI / 2, label: 'West Garden Terrace' },
    { id: 'door-east', kind: 'door', x: 26.2, z: 7.0, rotation: -Math.PI / 2, label: 'East Garden Terrace' },
    { id: 'ramp-center', kind: 'ramp', x: 0, z: 1.6, label: 'Accessible Boulevard' },
    // Heaters flanking the warm zone
    { id: 'heater-nw-1', kind: 'heater', x: -17.8, z: -11.4, label: 'Radiant Heater NW' },
    { id: 'heater-nw-2', kind: 'heater', x: -12.4, z: -11.4, label: 'Radiant Heater N-Inner W' },
    { id: 'heater-ne-1', kind: 'heater', x: 12.4, z: -11.4, label: 'Radiant Heater N-Inner E' },
    { id: 'heater-ne-2', kind: 'heater', x: 17.8, z: -11.4, label: 'Radiant Heater NE' },
    { id: 'heater-mid-w', kind: 'heater', x: -7.25, z: -6.5, label: 'Warm Core Heater W' },
    { id: 'heater-mid-e', kind: 'heater', x: 7.25, z: -6.5, label: 'Warm Core Heater E' },
    { id: 'heater-res-a', kind: 'heater', x: -18.2, z: -15.0, label: 'Reserve Alcove Heater' },
    // Decorative greenery framing perimeter
    { id: 'plant-1', kind: 'plant', x: -24.2, z: -16.2 },
    { id: 'plant-2', kind: 'plant', x: 24.2, z: -16.2 },
    { id: 'plant-3', kind: 'plant', x: -24.2, z: -2.0 },
    { id: 'plant-4', kind: 'plant', x: 24.2, z: -2.0 },
    { id: 'plant-5', kind: 'plant', x: -24.2, z: 16.0 },
    { id: 'plant-6', kind: 'plant', x: 24.2, z: 16.0 },
    { id: 'plant-7', kind: 'plant', x: -7.6, z: 16.2 },
    { id: 'plant-8', kind: 'plant', x: 7.6, z: 16.2 },
  ];
}

function buildTables(): Table[] {
  const cols = [-20.5, -15.2, -9.9, -4.6, 4.6, 9.9, 15.2, 20.5];
  const rows = [-9.2, -3.8, 1.6, 7.0, 12.4];
  const tables: Table[] = [];

  let num = 1;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols.length; c++) {
      const x = cols[c];
      const z = rows[r];
      const zones: ZoneType[] = [];

      const isInnerAisle = c === 3 || c === 4;
      const isWarmBay =
        (r === 0 && c >= 1 && c <= 6) ||
        (r === 1 && c >= 2 && c <= 5);
      const isAccessibleBay =
        isInnerAisle ||
        (r === 4 && (c === 2 || c === 5));
      const isColdEdge =
        (r >= 3 && (c === 0 || c === 7)) ||
        (r === 4 && (c === 1 || c === 6));

      if (isWarmBay) zones.push('warm');
      if (isAccessibleBay) zones.push('accessible');
      if (isColdEdge) zones.push('cold');
      if (zones.length === 0) zones.push('standard');

      const section =
        c <= 1
          ? 'West Terrace'
          : c <= 3
            ? 'West Courtyard'
            : c <= 5
              ? 'East Courtyard'
              : 'East Terrace';

      tables.push({
        id: `table-${num}`,
        number: num,
        label: `T${String(num).padStart(2, '0')}`,
        capacity: 10,
        zones,
        position: { x, z },
        isReserve: false,
        isActive: true,
        section,
      });
      num++;
    }
  }

  // Reserve Table A: Explicitly supports BOTH Warm & Wheelchair Accessible zones!
  tables.push({
    id: RESERVE_TABLE_A_ID,
    number: 41,
    label: 'R1',
    capacity: 10,
    zones: ['warm', 'accessible'],
    position: { x: -14.8, z: -14.8 },
    isReserve: true,
    isActive: false,
    section: 'North-West Reserve Alcove',
    notes: 'Reserve table with adjacent radiant heater and 2.4m wheelchair clearance.',
  });

  // Reserve Table B: Standard + Accessible reserve
  tables.push({
    id: RESERVE_TABLE_B_ID,
    number: 42,
    label: 'R2',
    capacity: 10,
    zones: ['standard', 'accessible'],
    position: { x: 14.8, z: -14.8 },
    isReserve: true,
    isActive: false,
    section: 'North-East Reserve Alcove',
    notes: 'Backup accessible reserve table flanking the stage.',
  });

  return tables;
}

/**
 * Generates exact family sizes summing to 400 across 48 families.
 * Mostly 7-10 members per family (with Sharma & Verma guaranteed large enough to feature elders).
 */
function buildFamilySizes(): number[] {
  // 48 families -> sum = 400
  // 16 families of 9 = 144, 16 families of 8 = 128, 8 families of 10 = 80, 8 families of 6 = 48 => total 400!
  return [
    // Sharma (0), Verma (1)
    9, 9,
    // 14 more of 9
    9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9,
    // 16 of 8
    8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8,
    // 8 of 10
    10, 10, 10, 10, 10, 10, 10, 10,
    // 8 of 6
    6, 6, 6, 6, 6, 6, 6, 6,
  ];
}

export function createInitialDemoState(): SeatingState {
  const rng = createRng(20261220);
  const tables = buildTables();
  const sizes = buildFamilySizes();

  const families: Family[] = FAMILY_NAMES.map((name, idx) => ({
    id: `fam-${idx + 1}`,
    name: `${name} Family`,
    side: idx < 22 ? 'bride' : idx < 44 ? 'groom' : 'shared',
    priority: idx < 8 ? 'vip' : 'standard',
    colorHex: FAMILY_PALETTE[idx % FAMILY_PALETTE.length],
  }));

  const guests: Guest[] = [];
  let gCounter = 1;

  // Deterministic special guests + 400 total
  for (let fIdx = 0; fIdx < families.length; fIdx++) {
    const fam = families[fIdx];
    const surname = FAMILY_NAMES[fIdx];
    const count = sizes[fIdx];

    for (let m = 0; m < count; m++) {
      // Exact hero characters
      if (fIdx === 0 && m === 0) {
        guests.push({
          id: UNCLE_SHARMA_ID,
          name: 'Uncle Sharma (Rajesh)',
          familyId: fam.id,
          familyName: fam.name,
          ageGroup: 'elderly',
          needsWarm: true,
          avoidCold: true,
          needsWheelchair: false,
          isLocked: true,
          isProtected: true,
          isVip: true,
          roleLabel: 'Elderly VIP',
          tableId: null,
          seatIndex: null,
        });
        continue;
      }

      if (fIdx === 1 && m === 0) {
        guests.push({
          id: UNCLE_VERMA_ID,
          name: 'Uncle Verma (Dinesh)',
          familyId: fam.id,
          familyName: fam.name,
          ageGroup: 'elderly',
          needsWarm: true,
          avoidCold: true,
          needsWheelchair: false,
          isLocked: true,
          isProtected: true,
          isVip: true,
          roleLabel: 'Elderly VIP',
          tableId: null,
          seatIndex: null,
        });
        continue;
      }

      // Distribute realistic age & mobility profiles within total physical capacity:
      // Warm seats = 100 (10 active warm tables), Accessible seats = 120 (12 accessible tables, 40 overlap warm).
      let ageGroup: Guest['ageGroup'] = 'adult';
      let needsWarm = false;
      let avoidCold = false;
      let needsWheelchair = false;
      let isLocked = false;
      let isProtected = false;
      let roleLabel: string | undefined;

      // About 44 elderly guests (~11%), keeping warm capacity comfortably sufficient for Last-Minute RSVP too!
      if (m === 0 && fIdx >= 2 && fIdx < 34) {
        ageGroup = 'elderly';
        needsWarm = fIdx % 2 === 0;
        avoidCold = true;
        isProtected = true;
        if (fIdx < 6) isLocked = true;
        roleLabel = needsWarm ? 'Elder (Warm Zone)' : 'Elder (No Draught)';
      } else if (m === 1 && (fIdx === 3 || fIdx === 6 || fIdx === 9 || fIdx === 12 || fIdx === 15 || fIdx === 19 || fIdx === 24 || fIdx === 29 || fIdx === 35 || fIdx === 40 || fIdx === 44)) {
        ageGroup = fIdx % 3 === 0 ? 'elderly' : 'adult';
        needsWheelchair = true;
        needsWarm = ageGroup === 'elderly';
        avoidCold = ageGroup === 'elderly';
        isProtected = true;
        roleLabel = 'Wheelchair Access';
      } else if (m === count - 1 && fIdx % 3 === 0) {
        ageGroup = 'child';
        roleLabel = 'Child';
      }

      let firstName: string;
      if (ageGroup === 'elderly') {
        const list = rng() > 0.5 ? ELDERLY_MALE : ELDERLY_FEMALE;
        firstName = list[Math.floor(rng() * list.length)];
      } else if (ageGroup === 'child') {
        firstName = CHILD_NAMES[Math.floor(rng() * CHILD_NAMES.length)];
      } else {
        const list = rng() > 0.48 ? FIRST_NAMES_MALE : FIRST_NAMES_FEMALE;
        firstName = list[Math.floor(rng() * list.length)];
      }

      guests.push({
        id: `g-${String(gCounter).padStart(3, '0')}`,
        name: `${firstName} ${surname}`,
        familyId: fam.id,
        familyName: fam.name,
        ageGroup,
        needsWarm,
        avoidCold,
        needsWheelchair,
        isLocked,
        isProtected,
        isVip: fIdx < 4 && m < 2,
        roleLabel,
        tableId: null,
        seatIndex: null,
      });
      gCounter++;
    }
  }

  // Deterministic initial seating assignment respecting ALL hard constraints:
  // 1. Place Uncle Sharma on Table 4 (Warm + Accessible) and Uncle Verma on Table 5 (Warm + Accessible, opposite side of aisle!)
  const tableOccupants = new Map<string, Guest[]>();
  for (const t of tables) tableOccupants.set(t.id, []);

  const assignGuest = (guest: Guest, table: Table) => {
    const list = tableOccupants.get(table.id)!;
    if (list.length >= table.capacity) {
      throw new Error(`Initial table overflow on ${table.label}`);
    }
    guest.tableId = table.id;
    guest.seatIndex = list.length;
    list.push(guest);
  };

  const activeTables = tables.filter((t) => !t.isReserve);

  const sharma = guests.find((g) => g.id === UNCLE_SHARMA_ID)!;
  const verma = guests.find((g) => g.id === UNCLE_VERMA_ID)!;
  const table4 = activeTables.find((t) => t.number === 4)!; // warm + accessible, west aisle
  const table5 = activeTables.find((t) => t.number === 5)!; // warm + accessible, east aisle
  assignGuest(sharma, table4);
  assignGuest(verma, table5);

  // Build lookup of family already seated preferences
  const canFit = (guest: Guest, table: Table): boolean => {
    const occ = tableOccupants.get(table.id)!;
    if (occ.length >= table.capacity) return false;
    if (guest.needsWarm && !table.zones.includes('warm')) return false;
    if (guest.avoidCold && table.zones.includes('cold')) return false;
    if (guest.needsWheelchair && !table.zones.includes('accessible')) return false;
    // Rival rule
    if (guest.id === UNCLE_SHARMA_ID && occ.some((o) => o.id === UNCLE_VERMA_ID)) return false;
    if (guest.id === UNCLE_VERMA_ID && occ.some((o) => o.id === UNCLE_SHARMA_ID)) return false;
    return true;
  };

  // Assign remaining guests ordered by strictest constraints first (MRV)
  const remaining = guests
    .filter((g) => g.tableId === null)
    .sort((a, b) => {
      const score = (g: Guest) =>
        (g.needsWheelchair ? 8 : 0) +
        (g.needsWarm ? 4 : 0) +
        (g.avoidCold ? 2 : 0);
      const diff = score(b) - score(a);
      if (diff !== 0) return diff;
      return a.familyId.localeCompare(b.familyId);
    });

  for (const guest of remaining) {
    const candidates = activeTables.filter((t) => canFit(guest, t));
    // Prefer tables that already hold family members, then preserve warm/accessible capacity for constrained guests
    candidates.sort((tA, tB) => {
      const occA = tableOccupants.get(tA.id)!;
      const occB = tableOccupants.get(tB.id)!;
      const famA = occA.filter((o) => o.familyId === guest.familyId).length;
      const famB = occB.filter((o) => o.familyId === guest.familyId).length;
      if (famB !== famA) return famB - famA;

      // Save special-zone tables for guests who actually need them
      const savePenalty = (t: Table) => {
        let p = 0;
        if (!guest.needsWarm && t.zones.includes('warm')) p += 4;
        if (!guest.needsWheelchair && t.zones.includes('accessible')) p += 4;
        if (!guest.avoidCold && t.zones.includes('cold')) p -= 2; // safely use cold tables for able-bodied young adults!
        return p;
      };
      const spDiff = savePenalty(tA) - savePenalty(tB);
      if (spDiff !== 0) return spDiff;

      return occA.length - occB.length || tA.number - tB.number;
    });

    if (candidates.length === 0) {
      throw new Error(`No initial compatible table for guest ${guest.name}`);
    }
    assignGuest(guest, candidates[0]);
  }

  // Hard & soft constraint rules
  const rules: ConstraintRule[] = [
    {
      id: 'rule-rival-sharma-verma',
      type: 'separate_guests',
      severity: 'hard',
      weight: 1000,
      guestId: UNCLE_SHARMA_ID,
      otherGuestId: UNCLE_VERMA_ID,
      description: 'Uncle Sharma and Uncle Verma must not share a table.',
      active: true,
      isSystemDefault: true,
    },
    {
      id: 'rule-sys-warm',
      type: 'require_warm',
      severity: 'hard',
      weight: 900,
      description: 'Guests marked for radiant warmth must sit in a Warm Zone table.',
      active: true,
      isSystemDefault: true,
    },
    {
      id: 'rule-sys-avoid-cold',
      type: 'avoid_cold',
      severity: 'hard',
      weight: 900,
      description: 'Elderly and draught-sensitive guests must avoid Cold / Terrace Draught tables.',
      active: true,
      isSystemDefault: true,
    },
    {
      id: 'rule-sys-wheelchair',
      type: 'require_accessible',
      severity: 'hard',
      weight: 1000,
      description: 'Wheelchair users must sit at Wheelchair Accessible tables with wide clearance.',
      active: true,
      isSystemDefault: true,
    },
    {
      id: 'rule-sys-locks',
      type: 'lock_assignment',
      severity: 'hard',
      weight: 1000,
      description: 'Locked and VIP protected seating assignments must never be moved.',
      active: true,
      isSystemDefault: true,
    },
    {
      id: 'rule-soft-family',
      type: 'prefer_family_together',
      severity: 'soft',
      weight: 120,
      description: 'Prefer keeping members of the same family seated at the same table.',
      active: true,
      isSystemDefault: true,
    },
  ];

  return {
    guests,
    families,
    tables,
    rules,
    version: 1,
    lastUpdatedIso: new Date().toISOString(),
  };
}

export function getDefaultMishraRsvp(): RsvpPayload {
  return {
    familyName: 'Mishra Family',
    guestCount: 6,
    elderlyCount: 1,
    wheelchairCount: 1,
    childrenCount: 1,
    side: 'bride',
    needsWarmAll: false,
  };
}

export function buildRsvpGuests(
  payload: RsvpPayload,
  existingState: SeatingState,
): { family: Family; newGuests: Guest[] } {
  const familyNameClean = payload.familyName.trim();
  const existingFamily = existingState.families.find(
    (f) => f.name.toLowerCase() === familyNameClean.toLowerCase(),
  );
  const famId =
    existingFamily?.id ??
    `fam-rsvp-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;

  const family: Family = existingFamily ?? {
    id: famId,
    name: familyNameClean,
    side: payload.side,
    priority: 'vip',
    colorHex: '#A6FF36',
  };

  const baseName = familyNameClean.replace(/\s*family$/i, '').trim() || 'Guest';
  const presetNames =
    baseName.toLowerCase() === 'mishra'
      ? ['Kamla Mishra', 'Arjun Mishra', 'Raghav Mishra', 'Neha Mishra', 'Devansh Mishra', 'Anvi Mishra']
      : Array.from({ length: payload.guestCount }, (_, i) => `Guest ${i + 1} ${baseName}`);

  const newGuests: Guest[] = [];
  let elderlyLeft = payload.elderlyCount;
  let wheelLeft = payload.wheelchairCount;
  let childLeft = payload.childrenCount;

  for (let i = 0; i < payload.guestCount; i++) {
    let ageGroup: Guest['ageGroup'] = 'adult';
    let needsWarm = Boolean(payload.needsWarmAll);
    let avoidCold = false;
    let needsWheelchair = false;
    let isProtected = false;
    let roleLabel = 'Last-Minute RSVP';

    if (elderlyLeft > 0) {
      ageGroup = 'elderly';
      needsWarm = true;
      avoidCold = true;
      isProtected = true;
      roleLabel = 'Elderly RSVP (Warm)';
      elderlyLeft--;
    } else if (wheelLeft > 0) {
      ageGroup = 'adult';
      needsWheelchair = true;
      isProtected = true;
      roleLabel = 'Wheelchair RSVP';
      wheelLeft--;
    } else if (childLeft > 0) {
      ageGroup = 'child';
      roleLabel = 'Child RSVP';
      childLeft--;
    }

    const displayName = presetNames[i] ?? `${baseName} Member ${i + 1}`;
    newGuests.push({
      id: `g-rsvp-${famId}-${i + 1}`,
      name: displayName,
      familyId: family.id,
      familyName: family.name,
      ageGroup,
      needsWarm,
      avoidCold,
      needsWheelchair,
      isLocked: false,
      isProtected,
      isPending: true,
      addedViaRsvp: true,
      roleLabel,
      tableId: null,
      seatIndex: null,
    });
  }

  return { family, newGuests };
}
