import { layer } from '../layers';
import type { BackdropTransform } from '../../generator/view';
import { FIGURE_ART } from '../figures';
import type { DrawFn, ThemeArt } from '../types';
import {
  GRAIN,
  SHADE,
  SHEEN,
  SIDE,
  SPHERE,
  dots,
  drawBicycle,
  drawCloud,
  lobed,
  shaded,
  shadow,
} from './park';

const GLASS = '#27313b';
const TYRE = '#1f2023';
const ARCH = '#121315';
const RIM = '#a9adb0';
const HEADLAMP = '#f1ede0';
const TAIL = '#8a1f1f';

/** Two road wheels with arches, tyres, rims and hubs (four elements). */
const roadWheels = (x0: number, x1: number, r = 9, cy = 41) => {
  const p: [number, number][] = [
    [x0, cy],
    [x1, cy],
  ];
  return (
    <>
      <path d={dots(p, r + 1.6)} fill={ARCH} />
      <path d={dots(p, r)} fill={TYRE} />
      <path d={dots(p, r * 0.58)} fill={RIM} />
      <path d={dots(p, r * 0.2)} fill="#4a4d50" />
    </>
  );
};

interface CarModel {
  body: string;
  glass: string;
  pillar: string;
  wheels: [number, number];
  front: number;
  rear: number;
  roof: number;
}

const CARS: CarModel[] = [
  {
    // hatchback
    body: 'M-46 38C-47 30-46 24-42 22L-36 20L-24 7C-21 5-16 4-8 4H10C16 4 20 7 26 14L40 18C45 19 47 25 47 32V38C47 40 45 41 43 41H-44C-46 41-46 40-46 38Z',
    glass: 'M-34 20L-22 9C-19 7-15 6-8 6H8C13 6 17 8 22 14L25 20Z',
    pillar: 'M-5 6V20M-34 20L-37 21',
    wheels: [-29, 30],
    front: 47,
    rear: -46,
    roof: 4,
  },
  {
    // saloon
    body: 'M-47 36C-47 28-46 24-42 23L-30 21L-20 10C-17 7-12 6-4 6H8C13 6 17 8 22 14L28 21L42 23C46 24 47 28 47 34V38C47 40 45 41 43 41H-45C-47 41-47 39-47 36Z',
    glass: 'M-27 21L-18 11C-15 9-11 8-4 8H8C12 8 15 10 19 14L24 21Z',
    pillar: 'M-1 8V21',
    wheels: [-30, 30],
    front: 47,
    rear: -47,
    roof: 6,
  },
  {
    // estate
    body: 'M-47 36C-47 26-46 20-44 9C-43 6-40 5-36 5H8C14 5 18 8 24 14L40 19C45 20 47 25 47 32V38C47 40 45 41 43 41H-45C-47 41-47 39-47 36Z',
    glass: 'M-42 20L-40 8H7C12 8 15 10 20 15L23 20Z',
    pillar: 'M-1 8V20M-22 8V20',
    wheels: [-30, 30],
    front: 47,
    rear: -47,
    roof: 5,
  },
  {
    // small city car
    body: 'M-40 36C-41 24-38 14-30 8C-22 2-6 0 6 1C18 2 26 8 32 16C38 18 41 24 41 32V38C41 40 39 41 37 41H-38C-40 41-40 39-40 36Z',
    glass: 'M-30 18C-26 10-18 6-6 5C6 5 14 8 20 16L22 19Z',
    pillar: 'M-4 5V19',
    wheels: [-25, 25],
    front: 41,
    rear: -40,
    roof: 1,
  },
];

/** Shared car body: paint, glass, trim, lights, wheels. */
const car = (m: CarModel, c: string, a: string) => (
  <>
    {shadow(m.front - 2, 0, 3)}
    {shaded(m.body, c)}
    <path d={m.glass} fill={GLASS} />
    <path d={m.glass} fill={SHEEN} />
    <path d={m.pillar} stroke={c} strokeWidth="2.6" />
    <path
      d={`M${m.rear + 2} 29H${m.front - 2}M${m.wheels[0] + 14} 22V38M${m.wheels[1] - 13} 22C${m.wheels[1] - 11} 30 ${m.wheels[1] - 11} 34 ${m.wheels[1] - 13} 38`}
      stroke="#000"
      strokeOpacity="0.22"
      strokeWidth="0.7"
      fill="none"
    />
    <path d={`M${m.rear} 35H${m.front}V39H${m.rear}Z`} fill="#2c2e31" />
    <path d={`M${m.rear + 1} 30.5H${m.front - 1}V32H${m.rear + 1}Z`} fill={a} />
    <path d={`M${m.front - 4} 23L${m.front} 24V28L${m.front - 5} 27Z`} fill={HEADLAMP} />
    <path d={`M${m.rear} 24L${m.rear + 3} 23V29L${m.rear} 29Z`} fill={TAIL} />
    {roadWheels(m.wheels[0], m.wheels[1])}
  </>
);

const cityDraw: Record<string, DrawFn> = {
  car: ({ c, a, d, v }) => {
    const m = CARS[v % CARS.length]!;
    return (
      <g>
        {car(m, c, a)}
        {d === 1 && (
          <g>
            <path
              d={`M-20 ${m.roof - 1}V${m.roof - 3}M10 ${m.roof - 1}V${m.roof - 3}`}
              stroke="#2a2b2d"
              strokeWidth="1.4"
            />
            {shaded(
              `M-24 ${m.roof - 3}C-24 ${m.roof - 9} 14 ${m.roof - 10} 16 ${m.roof - 3}Z`,
              '#2c2e31',
            )}
          </g>
        )}
      </g>
    );
  },
  taxi: ({ c, a, d, v }) => {
    const cab = v % 2 === 0;
    const m: CarModel = cab
      ? {
          body: 'M-46 36C-46 22-45 10-42 2C-41-2-38-3-34-3H12C18-3 21 0 24 8L28 18L42 22C46 23 47 28 47 34V38C47 40 45 41 43 41H-44C-46 41-46 39-46 36Z',
          glass: 'M-40 16L-38 1H-16V16Z M-13 16V1H10C14 1 17 4 19 9L22 16Z',
          pillar: 'M-27 1V16',
          wheels: [-30, 31],
          front: 47,
          rear: -46,
          roof: -3,
        }
      : CARS[1]!;
    return (
      <g>
        {car(m, c, '#2c2e31')}
        <path d={`M-6 ${m.roof}V${m.roof - 5}H8V${m.roof}Z`} fill="#e9b44a" />
        {d === 1 && (
          <g>
            <path d={cab ? 'M-38 18H-4V32H-38Z' : 'M-24 22H14V32H-24Z'} fill={a} />
            <path
              d={cab ? 'M-34 23H-10M-34 27H-16' : 'M-20 25.5H8M-20 28.5H0'}
              stroke="#f4efe2"
              strokeWidth="1.4"
            />
          </g>
        )}
      </g>
    );
  },
  van: ({ c, a, d, v }) =>
    v % 2 === 0 ? (
      <g>
        {shadow(46, 0, 3)}
        {shaded(
          'M-47 38V-4C-47-7-45-8-42-8H18C24-8 28-4 32 2L40 14C45 16 47 20 47 28V38C47 40 45 41 43 41H-45C-47 41-47 40-47 38Z',
          c,
        )}
        <path d="M19-3H24C27-3 29 0 31 3L37 13H19Z" fill={GLASS} />
        <path d="M19-3H24C27-3 29 0 31 3L37 13H19Z" fill={SHEEN} />
        <path d="M16-8V38M-12-6V36M-46 20H46" stroke="#000" strokeOpacity="0.2" strokeWidth="0.7" />
        <path d="M-47 33H47V38H-47Z" fill="#2c2e31" />
        <path d="M43 18L47 19V24L42 23Z" fill={HEADLAMP} />
        <path d="M-47 18H-44V28H-47Z" fill={TAIL} />
        {roadWheels(-30, 30)}
        {d === 1 && (
          <path
            d="M-42-12H10M-42-9H10M-38-12V-9M-30-12V-9M-22-12V-9M-14-12V-9M-6-12V-9M2-12V-9M-38-9V-8M6-9V-8"
            stroke="#a9adb0"
            strokeWidth="1.3"
          />
        )}
        <path d="M-40 4H8" stroke={a} strokeWidth="3" />
      </g>
    ) : (
      <g>
        {shadow(46, 0, 3)}
        {shaded('M-47 40V-22H16V40Z', c, SIDE)}
        {shaded(
          'M16 38V-2C16-5 18-6 21-6H30C34-6 36-4 39 2L45 14C47 17 47 20 47 28V38C47 40 45 41 43 41H16Z',
          '#e8e5de',
        )}
        <path d="M22-2H30C33-2 35 0 37 3L41 12H22Z" fill={GLASS} />
        <path d="M22-2H30C33-2 35 0 37 3L41 12H22Z" fill={SHEEN} />
        <path d="M-47 34H47V40H-47Z" fill="#2c2e31" />
        <path d="M43 18L47 19V24L42 23Z" fill={HEADLAMP} />
        {roadWheels(-30, 32)}
        <path d="M-47-22H16" stroke="#000" strokeOpacity="0.2" strokeWidth="1" />
        {d === 1 && <path d="M-40-12H8V2H-40Z" fill={a} />}
      </g>
    ),
  bus: ({ c, a, d, v }) =>
    v % 2 === 0 ? (
      <g>
        {shadow(48, 0, 2.6, 49)}
        {shaded('M-48 46V8C-48 4-46 2-42 2H44C47 2 48 4 48 8V46Z', c)}
        <path d="M-44 7H45V18H-44Z M-44 26H30V34H-44Z" fill={GLASS} />
        <path d="M-44 7H45V18H-44Z M-44 26H30V34H-44Z" fill={SHEEN} />
        <path
          d="M-26 7V18M-8 7V18M10 7V18M28 7V18M-26 26V34M-8 26V34M10 26V34"
          stroke={c}
          strokeWidth="1.6"
        />
        <path d="M33 25H45V45H33Z" fill="#3a4048" />
        <path d="M39 25V45" stroke={c} strokeWidth="0.8" />
        <path d="M-48 20H48V23H-48Z" fill={a} />
        <path d="M36 3.5H46V6H36Z" fill="#e0a83a" />
        <path d="M-48 43H48V46H-48Z" fill="#000" opacity="0.25" />
        {roadWheels(-30, 22, 6.2, 43.8)}
        {d === 1 && <path d="M-21 35.5H13V41H-21Z" fill="#ebe5d6" />}
      </g>
    ) : (
      <g>
        {shadow(48, 0, 2.6, 49)}
        {shaded('M-48 46V20C-48 17-46 16-43 16H44C47 16 48 18 48 22V46Z', c)}
        <path d="M-30 13H10V16H-30Z" fill="#9a9fa3" />
        <path d="M-44 21H30V33H-44Z" fill={GLASS} />
        <path d="M-44 21H30V33H-44Z" fill={SHEEN} />
        <path d="M-26 21V33M-8 21V33M10 21V33" stroke={c} strokeWidth="1.6" />
        <path d="M33 20H45V45H33Z" fill="#3a4048" />
        <path d="M39 20V45" stroke={c} strokeWidth="0.8" />
        <path d="M-48 35H48V37H-48Z" fill={a} />
        <path d="M-48 43H48V46H-48Z" fill="#000" opacity="0.25" />
        {roadWheels(-30, 22, 6.2, 43.8)}
        {d === 1 && <path d="M-21 37.5H13V42.5H-21Z" fill="#ebe5d6" />}
      </g>
    ),
  bicycle: drawBicycle,
  scooter: ({ c, a, d, v }) => (
    <g>
      {shadow(40, 0, 2.6)}
      <path
        d={dots(
          [
            [-26, 42],
            [26, 42],
          ],
          7.4,
        )}
        fill={TYRE}
      />
      <path
        d={dots(
          [
            [-26, 42],
            [26, 42],
          ],
          3.6,
        )}
        fill={RIM}
      />
      {v % 2 === 0 ? (
        <g>
          {shaded('M-40 38C-42 26-36 14-20 12H-2L4 32L-4 38Z', c)}
          {shaded('M4 36L16 0C17-4 24-4 24 0L24 26C24 34 18 38 4 36Z', c, SIDE)}
          <path d="M14 36C16 28 22 26 30 28L32 34C26 32 22 33 20 36Z" fill={c} />
          <path d="M-2 36H8" stroke="#2c2c2c" strokeWidth="2.4" />
          <path d="M-34 10C-34 4-8 4-6 10L-8 13H-32Z" fill={a} />
        </g>
      ) : (
        <g>
          {shaded('M-40 36C-40 26-34 18-22 16H0L6 28C8 32 6 36 2 36Z', c)}
          {shaded('M2 36L18 2C19-2 25-2 25 2L20 24C18 32 12 36 2 36Z', c, SIDE)}
          <path d="M18 4L26 42" stroke="#3a3a3a" strokeWidth="2" />
          <path d="M-30 14C-30 8-6 8-4 14L-6 17H-28Z" fill={a} />
        </g>
      )}
      <path d="M20-2V-8M14-8H30" stroke="#2c2c2c" strokeWidth="2" />
      <path d="M26-6C30-6 32-3 30 0H25Z" fill={HEADLAMP} />
      {d === 1 && (
        <g>
          <path d="M-42-4C-42-8-40-9-36-9H-24C-20-9-18-8-18-4V8H-42Z" fill="#2d2f32" />
          <path d="M-42-4C-42-8-40-9-36-9H-24C-20-9-18-8-18-4V8H-42Z" fill={SPHERE} />
        </g>
      )}
    </g>
  ),
  'street-lamp': ({ c, a, d, v }) => (
    <g>
      {shadow(12, 0, 2.2)}
      {v % 2 === 0 ? (
        <g>
          {shaded('M-8 50V44L-5 40V34L-2.6 28L-2-30H2L2.6 28L5 34V40L8 44V50Z', c, SIDE)}
          <path
            d="M0-30C-6-36-14-34-22-34M0-30C6-36 14-34 22-34M0-30V-38"
            stroke={c}
            strokeWidth="2.4"
            fill="none"
          />
          <path d="M-27-34H-17L-18-22H-26ZM17-34H27L26-22H18Z" fill="#f1e6c2" />
          <path d="M-27-34H-17L-18-22H-26ZM17-34H27L26-22H18Z" fill={SHEEN} />
          {shaded(
            'M-29-34L-22-40L-15-34ZM15-34L22-40L29-34ZM-27-22H-17L-20-19H-24ZM17-22H27L24-19H20ZM-3-38L0-44L3-38Z',
            c,
          )}
        </g>
      ) : (
        <g>
          {shaded('M-4 50L-3 46L-2-36H2L3 46L4 50Z', c, SIDE)}
          <path d="M0-35C4-44 14-46 30-44" stroke={c} strokeWidth="2.4" fill="none" />
          {shaded('M22-47H42L40-41H24Z', c)}
          <path d="M25-41H39" stroke="#f4ecd0" strokeWidth="1.6" />
        </g>
      )}
      {d === 1 && (
        <g>
          <path d="M2-22H16M2 4H16" stroke="#3a3a3a" strokeWidth="1" />
          {shaded('M4-22H15V6L9.5 2L4 6Z', a, SIDE)}
          <path d="M6.5-16H12.5M6.5-12H12.5" stroke="#f4efe2" strokeWidth="1" />
        </g>
      )}
    </g>
  ),
  'traffic-light': ({ c, a, d, v }) => {
    const x = v % 2 === 0 ? 0 : 14;
    return (
      <g>
        {shadow(10, 0, 2)}
        {shaded('M-2.4 50V-30H2.4V50Z', c, SIDE)}
        {v % 2 === 1 && <path d="M0-28H14" stroke={c} strokeWidth="3" />}
        <path d={`M${x - 8.5}-50H${x + 8.5}V-14H${x - 8.5}Z`} fill={a} />
        {shaded(`M${x - 7.3}-49H${x + 7.3}V-15H${x - 7.3}Z`, c, SIDE)}
        <path d={dots([[x, -42]], 3.6)} fill="#d8453a" />
        <path
          d={dots(
            [
              [x, -32],
              [x, -22],
            ],
            3.6,
          )}
          fill="#3b3a33"
        />
        <path d={dots([[x, -42]], 6)} fill="#d8453a" opacity="0.18" />
        <path
          d={`M${x - 5}-45H${x + 5}M${x - 5}-35H${x + 5}M${x - 5}-25H${x + 5}`}
          stroke="#000"
          strokeWidth="1.4"
        />
        {shaded('M-5 4H5V16H-5Z', '#d2cdbf', SIDE)}
        {d === 1 && (
          <g>
            <path d="M-12-8H12V2H-12Z" fill="#2f5d9a" />
            <path d="M-8-3H6M2-6L7-3L2 0" stroke="#f4f2ec" strokeWidth="1.6" fill="none" />
          </g>
        )}
      </g>
    );
  },
  'post-box': ({ c, a, d, v }) =>
    v % 2 === 0 ? (
      <g>
        {shadow(18, 0, 2.6)}
        {shaded('M-14 44V-26H14V44Z', c, SIDE)}
        {shaded('M-17-28C-17-44 17-44 17-28Z', c, SPHERE)}
        {shaded('M-18-29H18V-25H-18Z M-16 44H16V50H-16Z', c, SHADE)}
        <path d="M-17 44H17V50H-17Z" fill="#000" opacity="0.35" />
        <path d="M-9-18H9V-14H-9Z" fill="#141414" />
        <path d="M-6-8H6V4H-6Z" fill={a} />
        <path d="M-4-5H4M-4-2H4M-4 1H2" stroke="#6b6b6b" strokeWidth="0.6" />
        {d === 1 && <path d="M-17-34H17V-30H-17Z M-4-40L0-44L4-40Z" fill="#c9a24a" />}
      </g>
    ) : (
      <g>
        {shadow(16, 0, 2.6)}
        <path d="M-3 50V8H3V50Z" fill="#2c2c2c" />
        {shaded('M-16 10V-22C-16-28-12-30-6-30H6C12-30 16-28 16-22V10Z', c, SIDE)}
        <path d="M-10-18H10V-14H-10Z" fill="#141414" />
        <path d="M-8-6H8V2H-8Z" fill={a} />
        {d === 1 && <path d="M-16-26H16V-22H-16Z" fill="#c9a24a" />}
      </g>
    ),
  'cafe-table': ({ c, a, d, v }) => {
    const chair = (x: number, flip: number) => (
      <path
        d={`M${x} 50L${x + 2 * flip} 32M${x + 14 * flip} 50L${x + 12 * flip} 32M${x - 1 * flip} 32H${x + 14 * flip}M${x} 32L${x - 2 * flip} 12C${x - 2 * flip} 10 ${x + 8 * flip} 9 ${x + 9 * flip} 12M${x - 1 * flip} 22H${x + 6 * flip}`}
        stroke={a}
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
    );
    return (
      <g>
        {shadow(40, 0, 3.4)}
        {chair(-40, 1)}
        {chair(38, -1)}
        <path d="M-1 -40V44M-8 50L0 44L8 50" stroke="#55585c" strokeWidth="1.8" fill="none" />
        <ellipse cx="0" cy="24" rx="17" ry="3" fill="#d9d4c8" />
        <path d="M-17 24C-17 26 17 26 17 24V26C17 28-17 28-17 26Z" fill="#9a958a" />
        <path
          d={dots(
            [
              [-6, 21.5],
              [6, 21.5],
            ],
            2.2,
          )}
          fill="#f4f1ea"
        />
        {v % 2 === 0 ? (
          <g>
            {shaded('M-46-24L0-42L46-24Q34-20 23-24Q11-20 0-24Q-11-20-23-24Q-34-20-46-24Z', c)}
            <path
              d="M0-42L-23-24Q-11-20 0-24ZM0-42L46-24Q34-20 23-24Z"
              fill="#000"
              opacity="0.12"
            />
          </g>
        ) : (
          <g>
            {shaded('M-46-24L-40-40H40L46-24Z', c)}
            <path d="M-46-24H46V-18H-46Z" fill={c} />
            <path d="M-46-24H46V-18H-46Z" fill="#000" opacity="0.15" />
          </g>
        )}
        {d === 1 && (
          <g>
            <path
              d="M-26 50L-20 22L-14 50M-25 46H-15"
              stroke="#7a5a3a"
              strokeWidth="1.4"
              fill="none"
            />
            <path d="M-25 24H-15L-14 42H-26Z" fill="#2a2d2c" />
            <path d="M-23 29H-17M-23 33H-18M-23 37H-17" stroke="#ece8de" strokeWidth="0.9" />
          </g>
        )}
      </g>
    );
  },
  kiosk: ({ c, a, d, v }) =>
    v % 2 === 0 ? (
      <g>
        {shadow(40, 0, 3)}
        {shaded('M-36 50V-14H36V50Z', c, SIDE)}
        <path d="M-28-8H28V16H-28Z" fill="#2b2a28" />
        <path
          d="M-26-6H-18V4H-26ZM-16-6H-8V4H-16ZM-6-6H2V4H-6ZM4-6H12V4H4ZM14-6H22V4H14Z"
          fill="#d8cfbd"
        />
        <path d="M-26 6H-16V14H-26ZM-4 6H6V14H-4ZM12 6H22V14H12Z" fill="#a8564a" />
        <path d="M-32 16H32V20H-32Z" fill="#8a7660" />
        {shaded('M-42-14L-36-30H36L42-14Z', c)}
        <path d="M-42-14H42L40-8H-40Z" fill={a} />
        <path d="M-30 26H30V44H-30Z" fill="#000" opacity="0.12" />
        {d === 1 && (
          <g>
            <path d="M30 50L33 28M46 50L43 28" stroke="#3a3a3a" strokeWidth="1.2" />
            <path d="M31 26H45V42H31Z" fill="#f2efe6" />
            <path d="M33 30H43M33 34H41M33 38H43" stroke="#222" strokeWidth="1.2" />
          </g>
        )}
      </g>
    ) : (
      <g>
        {shadow(22, 0, 3)}
        {shaded('M-18 46V-30H18V46Z', c, SIDE)}
        <path d="M-14-24H-2V4H-14ZM0-26H14V-4H0ZM2-2H14V20H2ZM-14 6H0V30H-14Z" fill="#ddd3bd" />
        <path
          d="M-12-20H-4M-12-14H-6M2-22H12M2-16H10M4 4H12M-12 12H-2"
          stroke="#6b5e4e"
          strokeWidth="1"
        />
        <path d="M-14-24H-2V4H-14ZM0-26H14V-4H0ZM2-2H14V20H2ZM-14 6H0V30H-14Z" fill={SIDE} />
        {shaded('M-20 46H20V50H-20ZM-20-30H20V-34H-20Z', c, SHADE)}
        {shaded('M-17-34C-17-46 17-46 17-34Z', c, SPHERE)}
        <path d="M-2-45L0-50L2-45Z" fill={c} />
        <path d="M-19-30H19" stroke={a} strokeWidth="1.6" />
        {d === 1 && <path d="M-14 32H14V44H-14Z" fill={a} />}
      </g>
    ),
  'market-stall': ({ c, a, d, v }) => (
    <g>
      {shadow(46, 0, 3)}
      <path d="M-42-18V50M42-18V50" stroke="#5a4a3a" strokeWidth="2" />
      {shaded('M-46 18H46V24H-46Z', a, SHADE, GRAIN)}
      <path d="M-40 24L-42 50M40 24L42 50" stroke={a} strokeWidth="2.4" />
      {shaded('M-44 18V6H-14V18Z M-12 18V6H14V18Z M16 18V6H44V18Z', a, SIDE)}
      <path
        d={
          v % 2 === 0
            ? dots(
                [
                  [-40, 5],
                  [-35, 4],
                  [-30, 5],
                  [-25, 4],
                  [-20, 5],
                  [-37, 1],
                  [-28, 1],
                  [-22, 1],
                ],
                3,
              )
            : dots(
                [
                  [-40, 5],
                  [-34, 4],
                  [-28, 5],
                  [-22, 4],
                  [-31, 0],
                  [-25, 0],
                ],
                3.4,
              )
        }
        fill="#d9782a"
      />
      <path
        d={dots(
          [
            [-8, 5],
            [-3, 4],
            [2, 5],
            [7, 4],
            [11, 5],
            [-5, 1],
            [5, 1],
          ],
          3,
        )}
        fill={v % 2 === 0 ? '#5f8a3a' : '#a8322d'}
      />
      <path
        d={dots(
          [
            [20, 5],
            [25, 4],
            [30, 5],
            [35, 4],
            [40, 5],
            [23, 1],
            [33, 1],
          ],
          3,
        )}
        fill={v % 2 === 0 ? '#c23a2e' : '#e3c24a'}
      />
      <path d="M-48-20L-40-42H40L48-20Z" fill={c} />
      <path
        d="M-32-42L-36-20H-24L-22-42ZM-12-42L-12-20H0V-42ZM8-42L12-20H24L18-42ZM28-42L36-20H46L38-42Z"
        fill="#f2ece0"
      />
      <path d="M-48-20L-40-42H40L48-20Z" fill={SHADE} />
      <path
        d="M-48-20Q-42-15-36-20Q-30-15-24-20Q-18-15-12-20Q-6-15 0-20Q6-15 12-20Q18-15 24-20Q30-15 36-20Q42-15 48-20Z"
        fill={c}
      />
      {d === 1 && (
        <g>
          <path d="M-6-16L-4-12M6-16L4-12" stroke="#3a3a3a" strokeWidth="0.8" />
          <path d="M-8-12H8V-2H-8Z" fill="#2a2d2c" />
          <path d="M-5-8H5M-5-5H2" stroke="#ece8de" strokeWidth="1" />
        </g>
      )}
    </g>
  ),
  'phone-box': ({ c, a, d }) => (
    <g>
      {shadow(18, 0, 2.6)}
      {shaded('M-16 47V-34H16V47Z', c, SIDE)}
      {shaded('M-18-34C-18-46 18-46 18-34Z', c, SPHERE)}
      <path d="M-14-35H14V-30H-14Z" fill={a} />
      <path d="M-5-33H5" stroke="#2a2a2a" strokeWidth="1.2" />
      <path
        d="M-12-26H-4.5V-16H-12ZM-3.5-26H3.5V-16H-3.5ZM4.5-26H12V-16H4.5ZM-12-15H-4.5V-5H-12ZM-3.5-15H3.5V-5H-3.5ZM4.5-15H12V-5H4.5ZM-12-4H-4.5V6H-12ZM-3.5-4H3.5V6H-3.5ZM4.5-4H12V6H4.5ZM-12 7H-4.5V17H-12ZM-3.5 7H3.5V17H-3.5ZM4.5 7H12V17H4.5Z"
        fill={GLASS}
      />
      <path d="M-12-26H12V17H-12Z" fill={SHEEN} />
      <path d="M-12 21H12V44H-12Z" fill="#000" opacity="0.12" />
      <path d="M-18 47H18V50H-18Z" fill="#3a3a3a" />
      <path d="M10 10V16" stroke="#c9c2b2" strokeWidth="1.4" />
      {d === 1 && <path d="M-11.5-14.5H3V-5.5H-11.5Z" fill="#ece6d4" />}
    </g>
  ),
  'street-tree': ({ c, a, d, v }) => {
    const crown =
      v % 2 === 0
        ? lobed(0, -22, 28, 28, 22, 14, 4)
        : `${lobed(-8, -14, 22, 24, 18, 11, 2)}${lobed(10, -26, 20, 22, 16, 11, 6)}`;
    return (
      <g>
        {shadow(24, 0, 3)}
        <path d="M-3 32C-2 18-3 6-2-4H2C3 6 2 18 3 32Z" fill="#5e4a3a" />
        <path d="M-3 32C-2 18-3 6-2-4H2C3 6 2 18 3 32Z" fill={SIDE} />
        {shaded(crown, c)}
        <path
          d={`${lobed(-12, -32, 9, 7, 5, 7, 2)}${lobed(8, -38, 8, 6, 5, 7, 4)}`}
          fill="#f4efc4"
          opacity="0.15"
        />
        <path d={lobed(0, -2, 18, 4, 4, 8, 3)} fill="#0b1309" opacity="0.18" />
        {shaded('M-22 50V32H22V50Z', a, SIDE)}
        <path d="M-23 30H23V34H-23Z" fill={a} />
        <path d="M-23 30H23V34H-23Z" fill="#000" opacity="0.15" />
        {d === 1 && (
          <path
            d="M-7 30V8M7 30V8M-7 8H7M-7 16H7M-7 24H7M-3 30V8M3 30V8"
            stroke="#26292b"
            strokeWidth="1.1"
            fill="none"
          />
        )}
      </g>
    );
  },
  bin: ({ c, a, d, v }) =>
    v % 2 === 0 ? (
      <g>
        {shadow(18, 0, 2.6)}
        {shaded('M-15 48V-20H15V48Z', c, SIDE)}
        <path d="M-15-4H15V0H-15Z" fill={a} />
        {shaded('M-17-20C-17-34 17-34 17-20Z', c, SPHERE)}
        <path d="M-10-24H10V-20H-10Z" fill="#111" />
        <path d="M-16 46H16V50H-16Z" fill="#2a2a2a" />
        {d === 1 && (
          <g>
            <path d="M-6-30L-5-40H3L4-30Z" fill="#f2efe8" />
            <path d="M-5.6-36H3.6V-33H-5.6Z" fill="#7a5a3a" />
          </g>
        )}
      </g>
    ) : (
      <g>
        {shadow(16, 0, 2.6)}
        <path d="M-2 50V-34H2V50Z" fill={c} />
        <path d="M-2 50V-34H2V50Z" fill={SIDE} />
        <path d="M-14-22C-14 4-10 12 0 12C10 12 14 4 14-22Z" fill="#d9dcd8" opacity="0.65" />
        <path d="M-15-26H15V-20H-15Z" fill={c} />
        <path d="M-15-26H15V-20H-15Z" fill={SHADE} />
        <path d="M-16-26H16" stroke={a} strokeWidth="1.2" />
        <path d="M-10 0C-6 8 6 8 10 0" stroke="#000" strokeOpacity="0.15" fill="none" />
        {d === 1 && <path d="M-8-18C-4-10 6-12 8-4C6 4-6 4-8-4Z" fill="#8a7a62" opacity="0.8" />}
      </g>
    ),
  cloud: drawCloud,
  aeroplane: ({ c, a, d, v }) => (
    <g>
      {d === 1 && (
        <path d="M-50 -1H-26M-50 3H-26" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="2.4" />
      )}
      {shaded('M-28 0C-28-4-22-6-14-6H34C42-6 48-3 48 1C46 4 40 5 34 5H-14C-22 5-28 4-28 0Z', c)}
      <path d={v % 2 === 0 ? 'M-26-3L-32-22H-24L-14-6Z' : 'M-26-3L-30-20H-20L-12-6Z'} fill={a} />
      <path d="M-28-1L-36 2H-26Z" fill={a} />
      <path d="M2 2L18 14H24L14 2Z" fill="#9aa0a6" />
      {v % 2 === 0 && <path d="M8 6H18V10H8Z" fill="#7d8389" />}
      <path d="M-8-2H34" stroke="#2a3340" strokeWidth="1.2" strokeDasharray="1.4 1.4" />
      <path d="M38-3C42-3 45-1 46 1H40Z" fill="#2a3340" />
    </g>
  ),
  helicopter: ({ c, a, d }) => (
    <g>
      <path d="M-42-26H42" stroke="#2a2a2a" strokeWidth="1.4" strokeOpacity="0.85" />
      <path d="M0-26V-18" stroke="#2a2a2a" strokeWidth="2" />
      {shaded('M-10-10L-44-14V-8L-10 2Z', c, SHADE)}
      <path d="M-44-14V-22L-40-22L-38-10Z" fill={c} />
      <circle
        cx="-42"
        cy="-12"
        r="5"
        fill="none"
        stroke="#2a2a2a"
        strokeWidth="0.6"
        strokeOpacity="0.7"
      />
      {shaded('M-14-8C-14-18 4-20 16-16C26-12 30 0 22 6H-8C-13 4-14 0-14-8Z', c, SPHERE)}
      <path d="M8-15C16-13 22-8 24-2H8Z" fill={GLASS} />
      <path d="M8-15C16-13 22-8 24-2H8Z" fill={SHEEN} />
      <path
        d="M-14 14H26C28 14 28 12 27 11M-6 6V14M14 6V14"
        stroke="#3a3a3a"
        strokeWidth="1.4"
        fill="none"
      />
      {d === 1 && <path d="M-14-4H24L22 1H-13Z" fill={a} />}
    </g>
  ),
};

/* ---------- Backdrops ---------- */

interface Street {
  sky: [string, string, string];
  far: string;
  /** Façade colours left to right. */
  fronts: string[];
  roof: string;
  trim: string;
  glass: string;
  awnings: string[];
  paving: [string, string];
  road: string;
  /** 0 Paris stone & mansards, 1 London brick, 2 Italian plaster with shutters. */
  style: number;
}

const STREETS: Street[] = [
  {
    sky: ['#9fb4c8', '#d6dee2', '#ebe9e2'],
    far: '#b9bec2',
    fronts: ['#e3d8c2', '#d9ccb2', '#e8dfcc', '#d2c4a8', '#e1d5bd', '#dacdb4', '#e6dbc6'],
    roof: '#6b7178',
    trim: '#f1ebdd',
    glass: '#4b5560',
    awnings: ['#7a2f2a', '#2f4a3a', '#22324a', '#8a6a3a'],
    paving: ['#bdb6a8', '#a19a8c'],
    road: '#5f6266',
    style: 0,
  },
  {
    sky: ['#aab5bf', '#d9dcdb', '#e8e4db'],
    far: '#b2b4b2',
    fronts: ['#8f5a44', '#a0694f', '#7e4c3a', '#b9a58a', '#94604a', '#e6e0d2', '#87523e'],
    roof: '#4d4f52',
    trim: '#eeeae0',
    glass: '#3f4850',
    awnings: ['#1f3a2c', '#5a2424', '#22324a', '#3a3d40'],
    paving: ['#b4b1aa', '#96938c'],
    road: '#55585c',
    style: 1,
  },
  {
    sky: ['#8fb0cf', '#cddbe4', '#efe8da'],
    far: '#c7c0b2',
    fronts: ['#d9a46a', '#e3c28c', '#c98a5a', '#e8d4ae', '#d6b07a', '#cf9a68', '#e6cfa0'],
    roof: '#9a5a3c',
    trim: '#f3ead6',
    glass: '#4a4f50',
    awnings: ['#3f6e4f', '#7a2f2a', '#2f5d8a', '#b0583a'],
    paving: ['#c9bba2', '#ab9d84'],
    road: '#6a6662',
    style: 2,
  },
];

const BASE = 286;

/** Rect sub-paths for a grid of windows. */
const windowGrid = (
  x: number,
  w: number,
  top: number,
  rows: number,
  cols: number,
  ww: number,
  wh: number,
  gap: number,
) => {
  let p = '';
  const pitch = w / cols;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const wx = x + k * pitch + (pitch - ww) / 2;
      const wy = top + r * (wh + gap);
      p += `M${wx.toFixed(1)} ${wy.toFixed(1)}h${ww}v${wh}h${-ww}Z`;
    }
  }
  return p;
};

export function cityBackdrop(variant: number, layers?: BackdropTransform | null) {
  const v = ((variant % 3) + 3) % 3;
  const st = STREETS[v]!;
  // Buildings: [x, width, height, window columns]
  const blocks: [number, number, number, number][] = [
    [-10, 120, 170, 4],
    [110, 96, 150, 3],
    [206, 104, 186, 4],
    [310, 70, 132, 2],
    [460, 110, 176, 4],
    [570, 92, 150, 3],
    [662, 150, 182, 5],
  ];
  const storey = 30;
  let glass = '';
  let sills = '';
  let shutters = '';
  let shops = '';
  let cornice = '';
  blocks.forEach(([x, w, h, cols]) => {
    const top = BASE - h;
    const rows = Math.floor((h - 52) / storey);
    glass += windowGrid(x + 6, w - 12, top + 18, rows, cols, 11, 18, storey - 18);
    sills += windowGrid(x + 6, w - 12, top + 36, rows, cols, 15, 2, storey - 2);
    if (st.style === 2)
      shutters += windowGrid(x + 6, w - 12, top + 18, rows, cols, 19, 18, storey - 18);
    shops += `M${x + 6} ${BASE - 34}h${w - 12}v34h${-(w - 12)}Z`;
    cornice += `M${x - 2} ${top - 3}h${w + 4}v5h${-(w + 4)}ZM${x} ${BASE - 40}h${w}v4h${-w}Z`;
  });
  // Side street opening between the 4th and 5th block, receding to a vanishing point.
  const vp = 412;
  return (
    <g>
      <defs>
        <linearGradient id="city-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={st.sky[0]} />
          <stop offset="0.75" stopColor={st.sky[1]} />
          <stop offset="1" stopColor={st.sky[2]} />
        </linearGradient>
        <linearGradient id="city-pave" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={st.paving[0]} />
          <stop offset="1" stopColor={st.paving[1]} />
        </linearGradient>
        <linearGradient id="city-road" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={st.road} stopOpacity="0.8" />
          <stop offset="1" stopColor={st.road} />
        </linearGradient>
        <linearGradient id="city-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="1" stopColor="#000" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      {layer(
        layers,
        'sky',
        <>
          <rect width="800" height="600" fill="url(#city-sky)" />
          <path
            d="M70 70C100 52 150 58 170 72C200 66 230 78 220 90H60C50 82 56 76 70 70ZM560 50C590 34 640 40 656 56C690 52 716 66 704 78H540C532 68 544 56 560 50Z"
            fill="#fff"
            opacity="0.5"
          />
        </>,
      )}
      {layer(
        layers,
        'far',
        <>
          {/* Distant skyline in haze. */}
          <path
            d={
              v === 0
                ? 'M0 200V150H40V130H70V160H120V120L132 92L144 120V170H200V140H240V190H600V150H630V110H640V70L648 110H660V150H700V130H760V160H800V200Z'
                : v === 1
                  ? 'M0 200V140H30V110H60V150H110V130H150V96C150 80 190 80 190 96V150H230V180H580V120H610V60H630V120H660V140H720V110H760V150H800V200Z'
                  : 'M0 200V160H50V140H90V170H140V120H160V80H176V120H200V160H600V130C600 100 660 100 660 130V150H720V120H760V160H800V200Z'
            }
            fill={st.far}
          />
          {/* Side street receding to the vanishing point. */}
          <path
            d={`M380 ${BASE}L${vp - 6} 250H${vp + 6}L460 ${BASE}Z`}
            fill={st.paving[0]}
            opacity="0.8"
          />
          <path d={`M380 ${BASE}V130L${vp - 6} 196V250Z`} fill={st.fronts[3]} />
          <path d={`M380 ${BASE}V130L${vp - 6} 196V250Z`} fill="#000" opacity="0.22" />
          <path d={`M460 ${BASE}V110L${vp + 6} 190V250Z`} fill={st.fronts[1]} />
          <path d={`M460 ${BASE}V110L${vp + 6} 190V250Z`} fill="#000" opacity="0.08" />
          <path d={`M${vp - 6} 196V250H${vp + 6}V190Z`} fill={st.far} />
          {/* Façades. */}
          {blocks.map(([x, w, h], i) => (
            <path
              key={i}
              d={`M${x} ${BASE}V${BASE - h}h${w}V${BASE}Z`}
              fill={st.fronts[i % st.fronts.length]}
            />
          ))}
          <path
            d={blocks.map(([x, w, h]) => `M${x} ${BASE}V${BASE - h}h${w}V${BASE}Z`).join('')}
            fill="url(#city-shade)"
          />
          {st.style === 0 && (
            <path
              d={blocks.map(([x, w, h]) => `M${x - 2} ${BASE - h}l8 -22h${w - 12}l8 22Z`).join('')}
              fill={st.roof}
            />
          )}
          {st.style === 1 && (
            <path
              d={blocks
                .map(
                  ([x, w, h], i) =>
                    `M${x + w * 0.2} ${BASE - h}v${-8 - (i % 2) * 4}h10v${8 + (i % 2) * 4}Z`,
                )
                .join('')}
              fill={st.roof}
            />
          )}
          {st.style === 2 && (
            <path
              d={blocks
                .map(([x, w, h]) => `M${x - 4} ${BASE - h}l${w / 2 + 4} -10l${w / 2 + 4} 10Z`)
                .join('')}
              fill={st.roof}
            />
          )}
          {shutters && <path d={shutters} fill="#5d7a5a" opacity="0.8" />}
          <path d={glass} fill={st.glass} />
          <path d={glass} fill="url(#city-shade)" />
          <path d={sills} fill={st.trim} opacity="0.85" />
          <path d={cornice} fill={st.trim} opacity="0.75" />
          <path d={shops} fill="#30363c" />
          <path d={shops} fill="url(#city-shade)" />
          <path
            d={blocks
              .map(
                ([x, w]) =>
                  `M${x + 10} ${BASE - 22}l14 -2v22h-14ZM${x + w - 24} ${BASE - 24}l14 -1v25h-14Z`,
              )
              .join('')}
            fill="#cfd6da"
            opacity="0.22"
          />
          <path
            d={blocks.map(([x, w]) => `M${x + 4} ${BASE - 34}h${w - 8}l4 10h${-w}Z`).join('')}
            fill={st.awnings[0]}
          />
          <path
            d={blocks
              .filter((_, i) => i % 2 === 1)
              .map(([x, w]) => `M${x + 4} ${BASE - 34}h${w - 8}l4 10h${-w}Z`)
              .join('')}
            fill={st.awnings[1]}
          />
          <path
            d={blocks
              .filter((_, i) => i % 3 === 2)
              .map(([x, w]) => `M${x + 4} ${BASE - 34}h${w - 8}l4 10h${-w}Z`)
              .join('')}
            fill={st.awnings[2]}
          />
        </>,
      )}
      {layer(
        layers,
        'ground',
        <>
          {/* Ground: far pavement, road, near pavement with converging joints. */}
          <rect y={BASE} width="800" height={600 - BASE} fill="url(#city-pave)" />
          <path d="M0 322H800V452H0Z" fill="url(#city-road)" />
          <path d="M0 322H800V326H0ZM0 452H800V458H0Z" fill="#cfc9bd" />
          <path d="M0 458H800V462H0Z" fill="#000" opacity="0.18" />
          <path
            d="M20 386h44v3h-44ZM140 386h44v3h-44ZM260 386h44v3h-44ZM380 386h44v3h-44ZM500 386h44v3h-44ZM620 386h44v3h-44ZM740 386h44v3h-44Z"
            fill="#e9e5da"
            opacity="0.75"
          />
          <path
            d={`${Array.from({ length: 17 }, (_, i) => {
              const x = -400 + i * 100;
              return `M${vp + (x - vp) * 0.12} 462L${x} 600`;
            }).join('')}M0 490H800M0 530H800M0 580H800M0 300H800M0 312H800`}
            stroke="#000"
            strokeOpacity="0.1"
            strokeWidth="1"
          />
          <rect y={BASE} width="800" height={600 - BASE} fill={GRAIN} opacity="0.3" />
        </>,
      )}
    </g>
  );
}

export const cityArt: ThemeArt = {
  backdrop: cityBackdrop,
  draw: { ...FIGURE_ART, ...cityDraw },
};
