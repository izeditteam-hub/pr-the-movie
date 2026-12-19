// SAMPLE DATA. Two made-up training weeks for a demo athlete, built on a real
// A/B/C program structure. Shown in the app with a "DEMO ATHLETE · SAMPLE DATA" badge.

const S = (weight_kg, reps, rpe = null, extra = {}) => ({ type: 'normal', weight_kg, reps, rpe, distance_meters: null, duration_seconds: null, ...extra });
const ex = (exercise_template_id, title, sets) => ({ exercise_template_id, title, sets });

export const DEMO_TEMPLATES = {
  '79D0BB3A': { primary_muscle_group: 'chest' },
  '0393F233': { primary_muscle_group: 'upper_back' },
  'C7973E0E': { primary_muscle_group: 'quadriceps' },
  '6A6C31A5': { primary_muscle_group: 'lats' },
  '422B08F1': { primary_muscle_group: 'shoulders' },
  'CC55119B': { primary_muscle_group: 'abdominals' },
  '94B7239B': { primary_muscle_group: 'triceps' },
  'DDCC3821': { primary_muscle_group: 'quadriceps' },
  '72CFFAD5': { primary_muscle_group: 'hamstrings' },
  '11A123F3': { primary_muscle_group: 'hamstrings' },
  'D8281C62': { primary_muscle_group: 'shoulders' },
  'E05C2C38': { primary_muscle_group: 'calves' },
  '7593855D': { primary_muscle_group: 'forearms' },
  'D8911FC4': { primary_muscle_group: 'abdominals' },
  '7EB3F7C3': { primary_muscle_group: 'chest' },
  'BF6ECE89': { primary_muscle_group: 'quadriceps' },
  '4F5866F8': { primary_muscle_group: 'lower_back' },
  'A5AC6449': { primary_muscle_group: 'biceps' },
  'C6C9B8A0': { primary_muscle_group: 'abdominals' },
};

export const DEMO_WORKOUTS = [
  // week 1
  {
    id: 'demo-a1', title: 'A: Upper body & strength',
    start_time: '2026-11-30T08:30:00+00:00', end_time: '2026-11-30T09:40:00+00:00',
    exercises: [
      ex('79D0BB3A', 'Bench Press (Barbell)', [S(27.5, 10, 6), S(30, 10, 7.5), S(30, 10, 8.5)]),
      ex('0393F233', 'Seated Cable Row - V Grip (Cable)', [S(40, 10, 7), S(40, 10, 8), S(35, 10, 8)]),
      ex('C7973E0E', 'Leg Press (Machine)', [S(50, 12, 6), S(60, 10, 7), S(80, 10, 8.5), S(90, 10, 9)]),
      ex('6A6C31A5', 'Lat Pulldown (Cable)', [S(40, 10, 9), S(40, 9, 10), S(40, 7, 10)]),
      ex('422B08F1', 'Lateral Raise (Dumbbell)', [S(7.5, 10, 8), S(7.5, 10, 9.5), S(7.5, 9, 10)]),
      ex('CC55119B', 'Cable Core Pallof Press', [S(17.5, 10, 8), S(17.5, 8, 9)]),
      ex('94B7239B', 'Triceps Rope Pushdown', [S(17.5, 11, 8), S(17.5, 10, 9), S(17.5, 9, 10)]),
    ],
  },
  {
    id: 'demo-b1', title: 'B: Legs & stability',
    start_time: '2026-12-02T08:40:00+00:00', end_time: '2026-12-02T09:45:00+00:00',
    exercises: [
      ex('DDCC3821', 'Squat (Smith Machine)', [S(40, 8, 7), S(40, 8, 8), S(45, 8, 9)]),
      ex('72CFFAD5', 'Romanian Deadlift (Dumbbell)', [S(12, 12, 7), S(14, 10, 8)]),
      ex('11A123F3', 'Seated Leg Curl (Machine)', [S(30, 12, 8), S(35, 12, 9), S(35, 9, 9.5)]),
      ex('D8281C62', 'Rear Delt Reverse Fly (Machine)', [S(22.5, 15, 8), S(22.5, 13, 9)]),
      ex('E05C2C38', 'Standing Calf Raise (Machine)', [S(55, 15, 8), S(55, 14, 9), S(55, 12, 9.5)]),
      ex('7593855D', 'Suitcase Carry (Dumbbell)', [S(16, null, 8, { distance_meters: 30 }), S(16, null, 8.5, { distance_meters: 30 })]),
      ex('D8911FC4', 'Dead Bug', [S(null, 10, 7), S(null, 8, 8)]),
    ],
  },
  {
    id: 'demo-c1', title: 'C: Hypertrophy & core',
    start_time: '2026-12-04T08:35:00+00:00', end_time: '2026-12-04T09:35:00+00:00',
    exercises: [
      ex('7EB3F7C3', 'Chest Press (Machine)', [S(30, 12, 7), S(35, 10, 8), S(35, 9, 9)]),
      ex('6A6C31A5', 'Lat Pulldown (Cable)', [S(40, 11, 9), S(40, 10, 10), S(40, 8, 10)]),
      ex('BF6ECE89', 'Dumbbell Step Up', [S(10, 10, 7), S(10, 9, 8), S(10, 8, 9)]),
      ex('4F5866F8', 'Back Extension (Hyperextension)', [S(null, 14, 7), S(null, 12, 8)]),
      ex('A5AC6449', 'Bicep Curl (Barbell)', [S(17.5, 12, 8), S(17.5, 10, 9.5)]),
      ex('422B08F1', 'Lateral Raise (Dumbbell)', [S(7.5, 12, 8), S(7.5, 11, 9.5)]),
      ex('C6C9B8A0', 'Plank', [S(null, null, 7, { duration_seconds: 40 }), S(null, null, 8, { duration_seconds: 35 })]),
    ],
  },
  // week 2
  {
    id: 'demo-a', title: 'A: Upper body & strength',
    start_time: '2026-12-07T08:30:00+00:00', end_time: '2026-12-07T09:44:00+00:00',
    exercises: [
      ex('79D0BB3A', 'Bench Press (Barbell)', [S(30, 10, 6), S(35, 10, 7.5), S(35, 12, 8.5)]),
      ex('0393F233', 'Seated Cable Row - V Grip (Cable)', [S(45, 10, 7), S(40, 10, 7.5), S(40, 10, 8)]),
      ex('C7973E0E', 'Leg Press (Machine)', [S(50, 12, 6), S(70, 10, 7), S(90, 12, 8.5), S(100, 11, 9)]),
      ex('6A6C31A5', 'Lat Pulldown (Cable)', [S(45, 10, 9.5), S(45, 9, 10), S(45, 6, 10)]),
      ex('422B08F1', 'Lateral Raise (Dumbbell)', [S(7.5, 10, 7), S(7.5, 12, 10), S(7.5, 10, 10)]),
      ex('CC55119B', 'Cable Core Pallof Press', [S(20, 10, 8.5), S(20, 5, 9)]),
      ex('94B7239B', 'Triceps Rope Pushdown', [S(20, 10, 8), S(20, 11, 9.5), S(20, 10, 10)]),
    ],
  },
  {
    id: 'demo-b', title: 'B: Legs & stability',
    start_time: '2026-12-09T08:40:00+00:00', end_time: '2026-12-09T09:52:00+00:00',
    exercises: [
      ex('DDCC3821', 'Squat (Smith Machine)', [S(40, 10, 7), S(50, 9, 8), S(50, 8, 9)]),
      ex('72CFFAD5', 'Romanian Deadlift (Dumbbell)', [S(14, 12, 7), S(16, 10, 8)]),
      ex('11A123F3', 'Seated Leg Curl (Machine)', [S(35, 12, 8), S(40, 10, 9), S(40, 8, 9.5)]),
      ex('D8281C62', 'Rear Delt Reverse Fly (Machine)', [S(25, 15, 8), S(25, 12, 9)]),
      ex('E05C2C38', 'Standing Calf Raise (Machine)', [S(60, 15, 8), S(60, 14, 9), S(60, 12, 9.5)]),
      ex('7593855D', 'Suitcase Carry (Dumbbell)', [S(20, null, 8, { distance_meters: 30 }), S(20, null, 8.5, { distance_meters: 30 }), S(20, null, 9, { distance_meters: 30 })]),
      ex('D8911FC4', 'Dead Bug', [S(null, 10, 7), S(null, 10, 8)]),
    ],
  },
  {
    id: 'demo-c', title: 'C: Hypertrophy & core',
    start_time: '2026-12-11T08:35:00+00:00', end_time: '2026-12-11T09:40:00+00:00',
    exercises: [
      ex('7EB3F7C3', 'Chest Press (Machine)', [S(35, 12, 7), S(40, 11, 8), S(40, 10, 9)]),
      ex('6A6C31A5', 'Lat Pulldown (Cable)', [S(45, 11, 9), S(45, 10, 10), S(45, 7, 10)]),
      ex('BF6ECE89', 'Dumbbell Step Up', [S(10, 10, 7), S(10, 10, 8), S(12, 8, 9)]),
      ex('4F5866F8', 'Back Extension (Hyperextension)', [S(null, 15, 7), S(null, 13, 8)]),
      ex('A5AC6449', 'Bicep Curl (Barbell)', [S(20, 12, 8), S(20, 10, 9.5)]),
      ex('422B08F1', 'Lateral Raise (Dumbbell)', [S(7.5, 14, 8), S(7.5, 12, 9.5)]),
      ex('C6C9B8A0', 'Plank', [S(null, null, 7, { duration_seconds: 45 }), S(null, null, 8, { duration_seconds: 40 }), S(null, null, 9, { duration_seconds: 35 })]),
    ],
  },
];

export const DEMO_NAME = 'Demo';
