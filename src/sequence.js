// Locations in viewer space. Each take pairs two lens positions with
// independent points of interest, vertical angles of view and camera rolls.
export const shots = [
  {
    label: 'Airframe',
    title: 'MCbrian 01',
    focus: 0.06,
    a: [[11.5, 6.52, 18.2], [-0.14, 0.19, 0.21], 20.7, 2],
    b: [[16.9, 11.1, 15.1], [-0.39, 0.05, 0.65], 20.4, -3],
  },
  {
    label: 'Aerial photography',
    title: 'A clear view below',
    focus: 0.4,
    a: [[6.42, 0.35, 3.6], [3.9, 0.04, 0], 17.3, -3],
    b: [[5.79, -2.72, 2.78], [4.05, 0.04, 0.01], 17.85, 2],
  },
  {
    label: 'Imaging',
    title: '90° camera tilt',
    focus: 0.52,
    a: [[5.3, -2.36, 1.53], [4.13, -0.04, 0], 15, -3],
    b: [[4.48, -2.81, -0.52], [4.13, -0.1, 0], 15, 1],
  },
  {
    label: 'Wing geometry',
    title: '1,330 mm span',
    focus: 0.08,
    a: [[0.29, 24.45, 2], [0.22, 0, 0], 30.9, 56],
    b: [[0.1, 23.7, 0.91], [0.25, 0, 0], 32, 94],
  },
  {
    label: 'Control surfaces',
    title: 'Aileron linkage',
    focus: 0.58,
    a: [[1.25, 4.3, 7.28], [0.03, 0.255, 4.47], 13.4, 2],
    b: [[-0.59, 4.1, 6.34], [0.037, 0.23, 4.42], 11.7, -4],
  },
  {
    label: 'Onboard computing',
    title: 'Raspberry Pi 5',
    focus: 0.55,
    isolated: true,
    a: [[0.33, 2.35, 2.3], [1.62, 0.13, 0], 17.7, 3],
    b: [[0.09, 2.81, 0.55], [1.64, 0.107, 0], 20.4, 6],
  },
  {
    label: 'Tail assembly',
    title: 'Twin ruddervators',
    focus: 0.27,
    a: [[-10.7, 2.12, 1.94], [-3.79, 0.57, 0.13], 32.5, 4],
    b: [[-10.9, 1.3, -1.87], [-3.65, 0.61, -0.07], 30, -2],
  },
  {
    label: 'Propulsion',
    title: 'Brushless drive',
    focus: 0.72,
    a: [[-5.55, 0.93, 3.51], [-4.64, 0.19, 0], 11.6, 3],
    b: [[-4.86, 0.275, 3.07], [-4.62, 0.18, 0], 11.7, -3],
  },
  {
    label: 'Profile',
    title: 'Electric pusher',
    focus: 0.11,
    a: [[-15, 8.65, 16.3], [0.1, 0.17, 0.68], 21, 4],
    b: [[-8.55, 4.36, 19], [0.08, 0.14, 0.05], 21.9, -1],
  },
]
export const take = 6
export const duration = take * shots.length
