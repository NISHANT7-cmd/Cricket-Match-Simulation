import type { PlayerAttributes, PlayerRole } from './cricketTypes.ts';
import { computeOverallRating } from './cricketTypes.ts';

export interface FranchiseSeed {
  shortCode: string;
  name: string;
  city: string;
  homeVenue: string;
  primaryColor: string;
  secondaryColor: string;
  headCoach: string;
  titlesWon: number;
  championshipYears: string;
  logoKey: string;
}

export const IPL_FRANCHISES: FranchiseSeed[] = [
  {
    shortCode: 'CSK',
    name: 'Chennai Super Kings',
    city: 'Chennai',
    homeVenue: 'M. A. Chidambaram Stadium, Chennai',
    primaryColor: '#EAB308',
    secondaryColor: '#1E3A8A',
    headCoach: 'Stephen Fleming',
    titlesWon: 5,
    championshipYears: '2010, 2011, 2018, 2021, 2023',
    logoKey: 'csk',
  },
  {
    shortCode: 'MI',
    name: 'Mumbai Indians',
    city: 'Mumbai',
    homeVenue: 'Wankhede Stadium, Mumbai',
    primaryColor: '#2563EB',
    secondaryColor: '#D4AF37',
    headCoach: 'Mahela Jayawardene',
    titlesWon: 5,
    championshipYears: '2013, 2015, 2017, 2019, 2020',
    logoKey: 'mi',
  },
  {
    shortCode: 'RCB',
    name: 'Royal Challengers Bengaluru',
    city: 'Bengaluru',
    homeVenue: 'M. Chinnaswamy Stadium, Bengaluru',
    primaryColor: '#DC2626',
    secondaryColor: '#111827',
    headCoach: 'Andy Flower',
    titlesWon: 1,
    championshipYears: '2025',
    logoKey: 'rcb',
  },
  {
    shortCode: 'KKR',
    name: 'Kolkata Knight Riders',
    city: 'Kolkata',
    homeVenue: 'Eden Gardens, Kolkata',
    primaryColor: '#7C3AED',
    secondaryColor: '#EAB308',
    headCoach: 'Chandrakant Pandit',
    titlesWon: 3,
    championshipYears: '2012, 2014, 2024',
    logoKey: 'kkr',
  },
  {
    shortCode: 'RR',
    name: 'Rajasthan Royals',
    city: 'Jaipur',
    homeVenue: 'Sawai Mansingh Stadium, Jaipur',
    primaryColor: '#EC4899',
    secondaryColor: '#1E40AF',
    headCoach: 'Rahul Dravid',
    titlesWon: 1,
    championshipYears: '2008',
    logoKey: 'rr',
  },
  {
    shortCode: 'SRH',
    name: 'Sunrisers Hyderabad',
    city: 'Hyderabad',
    homeVenue: 'Rajiv Gandhi Intl Stadium, Hyderabad',
    primaryColor: '#F97316',
    secondaryColor: '#18181B',
    headCoach: 'Daniel Vettori',
    titlesWon: 1,
    championshipYears: '2016',
    logoKey: 'srh',
  },
  {
    shortCode: 'DC',
    name: 'Delhi Capitals',
    city: 'New Delhi',
    homeVenue: 'Arun Jaitley Stadium, Delhi',
    primaryColor: '#0284C7',
    secondaryColor: '#DC2626',
    headCoach: 'Hemang Badani',
    titlesWon: 0,
    championshipYears: '',
    logoKey: 'dc',
  },
  {
    shortCode: 'PBKS',
    name: 'Punjab Kings',
    city: 'Mullanpur',
    homeVenue: 'Maharaja Yadavindra Singh Stadium, Mullanpur',
    primaryColor: '#EF4444',
    secondaryColor: '#CBD5E1',
    headCoach: 'Ricky Ponting',
    titlesWon: 0,
    championshipYears: '',
    logoKey: 'pbks',
  },
  {
    shortCode: 'GT',
    name: 'Gujarat Titans',
    city: 'Ahmedabad',
    homeVenue: 'Narendra Modi Stadium, Ahmedabad',
    primaryColor: '#0F172A',
    secondaryColor: '#D4AF37',
    headCoach: 'Ashish Nehra',
    titlesWon: 1,
    championshipYears: '2022',
    logoKey: 'gt',
  },
  {
    shortCode: 'LSG',
    name: 'Lucknow Super Giants',
    city: 'Lucknow',
    homeVenue: 'BRSABV Ekana Cricket Stadium, Lucknow',
    primaryColor: '#0EA5E9',
    secondaryColor: '#F59E0B',
    headCoach: 'Justin Langer',
    titlesWon: 0,
    championshipYears: '',
    logoKey: 'lsg',
  },
];

export const IPL_VENUES = [
  { name: 'Wankhede Stadium, Mumbai', pitch: 'Flat batting pitch', boundary: 66 },
  { name: 'M. A. Chidambaram Stadium, Chennai', pitch: 'Spin-friendly pitch', boundary: 68 },
  { name: 'M. Chinnaswamy Stadium, Bengaluru', pitch: 'Flat batting pitch', boundary: 62 },
  { name: 'Eden Gardens, Kolkata', pitch: 'Balanced pitch', boundary: 68 },
  { name: 'Narendra Modi Stadium, Ahmedabad', pitch: 'Balanced pitch', boundary: 72 },
  { name: 'Sawai Mansingh Stadium, Jaipur', pitch: 'Dry pitch', boundary: 70 },
  { name: 'Rajiv Gandhi Intl Stadium, Hyderabad', pitch: 'Flat batting pitch', boundary: 67 },
  { name: 'Arun Jaitley Stadium, Delhi', pitch: 'Slow pitch', boundary: 63 },
  { name: 'Maharaja Yadavindra Singh Stadium, Mullanpur', pitch: 'Green pitch', boundary: 69 },
  { name: 'BRSABV Ekana Cricket Stadium, Lucknow', pitch: 'Slow pitch', boundary: 72 },
] as const;

export interface RosterSeedItem {
  name: string;
  nationality: string;
  age: number;
  role: PlayerRole;
  battingStyle: string;
  bowlingStyle: string;
  jerseyNumber: number;
  isOverseas: boolean;
  basePrice: number;
  auctionPrice: number;
  isCaptain?: boolean;
  isWicketkeeper?: boolean;
  batBase: number;
  bowlBase: number;
  power?: number;
  pace?: number;
  spin?: number;
  death?: number;
}

function clamp(n: number, lo = 25, hi = 97): number {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

export function buildAttributes(item: RosterSeedItem): PlayerAttributes {
  const isSpin = item.role.toLowerCase().includes('spin') || item.bowlingStyle.toLowerCase().includes('spin') || item.bowlingStyle.toLowerCase().includes('break') || item.bowlingStyle.toLowerCase().includes('orthodox');
  const b = item.batBase;
  const w = item.bowlBase;
  const pow = item.power ?? b + 2;
  const pc = item.pace ?? (isSpin ? 32 : w);
  const sp = item.spin ?? (isSpin ? w : 30);
  const dt = item.death ?? Math.round((b + w) / 2);

  return {
    battingSkill: clamp(b),
    timing: clamp(b + 2),
    powerHitting: clamp(pow),
    strikeRotation: clamp(b - 1),
    againstPace: clamp(b + (item.isOverseas ? 2 : -1)),
    againstSpin: clamp(b + (item.isOverseas ? -3 : 3)),
    deathOverBatting: clamp(item.role.includes('Batter') || item.role.includes('All-rounder') ? (b + pow) / 2 : b - 6),
    pressureHandling: clamp(Math.max(b, w) + (item.isCaptain ? 6 : 0)),
    bowlingSkill: clamp(w),
    pace: clamp(pc),
    swing: clamp(isSpin ? 28 : w - 2),
    seam: clamp(isSpin ? 30 : w),
    spin: clamp(sp),
    accuracy: clamp(w + 2),
    variation: clamp(w + (isSpin ? 4 : -1)),
    deathOverBowling: clamp(item.role.includes('Fast') || item.role.includes('Medium') ? dt : w - 5),
    powerplayBowling: clamp(isSpin ? w - 4 : w + 2),
    fielding: clamp(72 + (35 - item.age) * 0.5),
    catching: clamp(74 + (item.isWicketkeeper ? 16 : 0)),
    throwing: clamp(73 + (34 - item.age) * 0.4),
    fitness: clamp(82 + (34 - item.age) * 0.6),
    stamina: clamp(80 + (34 - item.age) * 0.5),
    matchTemperament: clamp(Math.max(b, w) + (item.isCaptain ? 8 : 2)),
  };
}

// Editable starter squad profiles per franchise (15 players each = 150 players).
// Historical real-world career stats are intentionally NOT fabricated.
export const STARTER_SQUADS: Record<string, RosterSeedItem[]> = {
  CSK: [
    { name: 'Ruturaj Gaikwad', nationality: 'India', age: 29, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 31, isOverseas: false, basePrice: 200, auctionPrice: 1800, isCaptain: true, batBase: 86, bowlBase: 32, power: 82 },
    { name: 'Devon Conway', nationality: 'New Zealand', age: 34, role: 'Wicketkeeper Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 88, isOverseas: true, basePrice: 200, auctionPrice: 625, batBase: 84, bowlBase: 28, power: 78 },
    { name: 'Rachin Ravindra', nationality: 'New Zealand', age: 26, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 8, isOverseas: true, basePrice: 150, auctionPrice: 400, batBase: 81, bowlBase: 69, power: 79, spin: 71 },
    { name: 'Shivam Dube', nationality: 'India', age: 32, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 25, isOverseas: false, basePrice: 200, auctionPrice: 1200, batBase: 82, bowlBase: 62, power: 92, death: 83 },
    { name: 'Ravindra Jadeja', nationality: 'India', age: 37, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 8, isOverseas: false, basePrice: 200, auctionPrice: 1800, batBase: 76, bowlBase: 83, power: 80, spin: 84, death: 80 },
    { name: 'MS Dhoni', nationality: 'India', age: 44, role: 'Wicketkeeper Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 7, isOverseas: false, basePrice: 200, auctionPrice: 400, isWicketkeeper: true, batBase: 80, bowlBase: 25, power: 90, death: 91 },
    { name: 'Sam Curran', nationality: 'England', age: 27, role: 'Bowling All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm medium-fast', jerseyNumber: 58, isOverseas: true, basePrice: 200, auctionPrice: 240, batBase: 72, bowlBase: 79, pace: 78, death: 79 },
    { name: 'Ravichandran Ashwin', nationality: 'India', age: 39, role: 'Off Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 99, isOverseas: false, basePrice: 200, auctionPrice: 975, batBase: 62, bowlBase: 82, spin: 85 },
    { name: 'Matheesha Pathirana', nationality: 'Sri Lanka', age: 23, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 81, isOverseas: true, basePrice: 200, auctionPrice: 1300, batBase: 32, bowlBase: 86, pace: 93, death: 92 },
    { name: 'Khaleel Ahmed', nationality: 'India', age: 28, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNumber: 71, isOverseas: false, basePrice: 200, auctionPrice: 480, batBase: 36, bowlBase: 80, pace: 83, death: 76 },
    { name: 'Noor Ahmad', nationality: 'Afghanistan', age: 21, role: 'Left-arm Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm wrist spin', jerseyNumber: 15, isOverseas: true, basePrice: 200, auctionPrice: 1000, batBase: 34, bowlBase: 84, spin: 88 },
    { name: 'Rahul Tripathi', nationality: 'India', age: 34, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 52, isOverseas: false, basePrice: 75, auctionPrice: 340, batBase: 77, bowlBase: 32, power: 79 },
    { name: 'Deepak Hooda', nationality: 'India', age: 30, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 5, isOverseas: false, basePrice: 75, auctionPrice: 170, batBase: 72, bowlBase: 58, spin: 58 },
    { name: 'Anshul Kamboj', nationality: 'India', age: 25, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast', jerseyNumber: 14, isOverseas: false, basePrice: 30, auctionPrice: 340, batBase: 48, bowlBase: 74, pace: 78 },
    { name: 'Vijay Shankar', nationality: 'India', age: 34, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 59, isOverseas: false, basePrice: 50, auctionPrice: 120, batBase: 70, bowlBase: 60 },
  ],
  MI: [
    { name: 'Rohit Sharma', nationality: 'India', age: 38, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 45, isOverseas: false, basePrice: 200, auctionPrice: 1630, batBase: 86, bowlBase: 35, power: 89 },
    { name: 'Ryan Rickelton', nationality: 'South Africa', age: 29, role: 'Wicketkeeper Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 44, isOverseas: true, basePrice: 100, auctionPrice: 100, isWicketkeeper: true, batBase: 80, bowlBase: 28, power: 82 },
    { name: 'Tilak Varma', nationality: 'India', age: 23, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 9, isOverseas: false, basePrice: 200, auctionPrice: 800, batBase: 85, bowlBase: 45, power: 83 },
    { name: 'Suryakumar Yadav', nationality: 'India', age: 35, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 63, isOverseas: false, basePrice: 200, auctionPrice: 1635, batBase: 92, bowlBase: 30, power: 91, death: 89 },
    { name: 'Hardik Pandya', nationality: 'India', age: 32, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 33, isOverseas: false, basePrice: 200, auctionPrice: 1635, isCaptain: true, batBase: 82, bowlBase: 80, power: 90, pace: 84, death: 83 },
    { name: 'Naman Dhir', nationality: 'India', age: 26, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 19, isOverseas: false, basePrice: 30, auctionPrice: 525, batBase: 76, bowlBase: 55, power: 82 },
    { name: 'Will Jacks', nationality: 'England', age: 27, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 22, isOverseas: true, basePrice: 200, auctionPrice: 525, batBase: 81, bowlBase: 67, power: 86, spin: 69 },
    { name: 'Mitchell Santner', nationality: 'New Zealand', age: 33, role: 'Left-arm Spinner', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 74, isOverseas: true, basePrice: 200, auctionPrice: 200, batBase: 62, bowlBase: 82, spin: 83 },
    { name: 'Trent Boult', nationality: 'New Zealand', age: 36, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNumber: 18, isOverseas: true, basePrice: 200, auctionPrice: 1250, batBase: 40, bowlBase: 87, pace: 86, death: 80 },
    { name: 'Jasprit Bumrah', nationality: 'India', age: 32, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 93, isOverseas: false, basePrice: 200, auctionPrice: 1800, batBase: 36, bowlBase: 95, pace: 92, death: 96 },
    { name: 'Deepak Chahar', nationality: 'India', age: 33, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 90, isOverseas: false, basePrice: 200, auctionPrice: 925, batBase: 54, bowlBase: 79, pace: 78, death: 72 },
    { name: 'Karn Sharma', nationality: 'India', age: 38, role: 'Leg Spinner', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 3, isOverseas: false, basePrice: 50, auctionPrice: 50, batBase: 48, bowlBase: 74, spin: 76 },
    { name: 'Robin Minz', nationality: 'India', age: 23, role: 'Wicketkeeper Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 11, isOverseas: false, basePrice: 30, auctionPrice: 65, batBase: 70, bowlBase: 25, power: 76 },
    { name: 'Reece Topley', nationality: 'England', age: 31, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNumber: 38, isOverseas: true, basePrice: 75, auctionPrice: 75, batBase: 34, bowlBase: 78, pace: 82 },
    { name: 'Raj Angad Bawa', nationality: 'India', age: 23, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium-fast', jerseyNumber: 12, isOverseas: false, basePrice: 30, auctionPrice: 30, batBase: 67, bowlBase: 64 },
  ],
  RCB: [
    { name: 'Virat Kohli', nationality: 'India', age: 37, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 18, isOverseas: false, basePrice: 200, auctionPrice: 2100, batBase: 93, bowlBase: 34, power: 82, death: 86 },
    { name: 'Phil Salt', nationality: 'England', age: 29, role: 'Wicketkeeper Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 61, isOverseas: true, basePrice: 200, auctionPrice: 1150, batBase: 85, bowlBase: 26, power: 91 },
    { name: 'Rajat Patidar', nationality: 'India', age: 32, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 97, isOverseas: false, basePrice: 200, auctionPrice: 1100, isCaptain: true, batBase: 84, bowlBase: 30, power: 86 },
    { name: 'Liam Livingstone', nationality: 'England', age: 32, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 23, isOverseas: true, basePrice: 200, auctionPrice: 875, batBase: 81, bowlBase: 71, power: 93, spin: 71 },
    { name: 'Jitesh Sharma', nationality: 'India', age: 32, role: 'Wicketkeeper Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 99, isOverseas: false, basePrice: 100, auctionPrice: 1100, isWicketkeeper: true, batBase: 79, bowlBase: 24, power: 86, death: 82 },
    { name: 'Tim David', nationality: 'Australia', age: 29, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 8, isOverseas: true, basePrice: 200, auctionPrice: 300, batBase: 79, bowlBase: 35, power: 94, death: 87 },
    { name: 'Krunal Pandya', nationality: 'India', age: 34, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 24, isOverseas: false, basePrice: 200, auctionPrice: 575, batBase: 70, bowlBase: 78, spin: 79 },
    { name: 'Bhuvneshwar Kumar', nationality: 'India', age: 35, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast', jerseyNumber: 15, isOverseas: false, basePrice: 200, auctionPrice: 1075, batBase: 48, bowlBase: 84, pace: 80, death: 83 },
    { name: 'Josh Hazlewood', nationality: 'Australia', age: 34, role: 'Fast Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 38, isOverseas: true, basePrice: 200, auctionPrice: 1250, batBase: 35, bowlBase: 88, pace: 86, death: 85 },
    { name: 'Yash Dayal', nationality: 'India', age: 28, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNumber: 103, isOverseas: false, basePrice: 200, auctionPrice: 500, batBase: 32, bowlBase: 79, pace: 83, death: 78 },
    { name: 'Suyash Sharma', nationality: 'India', age: 22, role: 'Leg Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 5, isOverseas: false, basePrice: 30, auctionPrice: 260, batBase: 30, bowlBase: 77, spin: 80 },
    { name: 'Devdutt Padikkal', nationality: 'India', age: 25, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 37, isOverseas: false, basePrice: 200, auctionPrice: 200, batBase: 78, bowlBase: 28 },
    { name: 'Rasikh Dar', nationality: 'India', age: 25, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast', jerseyNumber: 77, isOverseas: false, basePrice: 30, auctionPrice: 600, batBase: 38, bowlBase: 76, pace: 80, death: 77 },
    { name: 'Swapnil Singh', nationality: 'India', age: 34, role: 'Left-arm Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 4, isOverseas: false, basePrice: 30, auctionPrice: 50, batBase: 54, bowlBase: 71, spin: 72 },
    { name: 'Jacob Bethell', nationality: 'England', age: 22, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 82, isOverseas: true, basePrice: 125, auctionPrice: 260, batBase: 75, bowlBase: 62, spin: 64 },
  ],
  KKR: [
    { name: 'Sunil Narine', nationality: 'West Indies', age: 37, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 74, isOverseas: true, basePrice: 200, auctionPrice: 1200, batBase: 78, bowlBase: 89, power: 91, spin: 92 },
    { name: 'Quinton de Kock', nationality: 'South Africa', age: 33, role: 'Wicketkeeper Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 12, isOverseas: true, basePrice: 200, auctionPrice: 360, isWicketkeeper: true, batBase: 84, bowlBase: 24, power: 84 },
    { name: 'Ajinkya Rahane', nationality: 'India', age: 37, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 27, isOverseas: false, basePrice: 150, auctionPrice: 150, isCaptain: true, batBase: 80, bowlBase: 25, power: 72 },
    { name: 'Venkatesh Iyer', nationality: 'India', age: 31, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 25, isOverseas: false, basePrice: 200, auctionPrice: 2375, batBase: 83, bowlBase: 61, power: 84 },
    { name: 'Rinku Singh', nationality: 'India', age: 28, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 35, isOverseas: false, basePrice: 200, auctionPrice: 1300, batBase: 85, bowlBase: 32, power: 90, death: 92 },
    { name: 'Andre Russell', nationality: 'West Indies', age: 37, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 12, isOverseas: true, basePrice: 200, auctionPrice: 1200, batBase: 82, bowlBase: 78, power: 96, pace: 86, death: 88 },
    { name: 'Ramandeep Singh', nationality: 'India', age: 28, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 19, isOverseas: false, basePrice: 100, auctionPrice: 400, batBase: 74, bowlBase: 64, power: 83 },
    { name: 'Harshit Rana', nationality: 'India', age: 24, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 22, isOverseas: false, basePrice: 100, auctionPrice: 400, batBase: 42, bowlBase: 83, pace: 89, death: 82 },
    { name: 'Varun Chakaravarthy', nationality: 'India', age: 34, role: 'Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 29, isOverseas: false, basePrice: 200, auctionPrice: 1200, batBase: 30, bowlBase: 89, spin: 91 },
    { name: 'Anrich Nortje', nationality: 'South Africa', age: 32, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 20, isOverseas: true, basePrice: 200, auctionPrice: 650, batBase: 30, bowlBase: 82, pace: 94, death: 78 },
    { name: 'Vaibhav Arora', nationality: 'India', age: 28, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast', jerseyNumber: 9, isOverseas: false, basePrice: 30, auctionPrice: 180, batBase: 36, bowlBase: 78, pace: 82 },
    { name: 'Angkrish Raghuvanshi', nationality: 'India', age: 20, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 18, isOverseas: false, basePrice: 30, auctionPrice: 300, batBase: 76, bowlBase: 34 },
    { name: 'Rahmanullah Gurbaz', nationality: 'Afghanistan', age: 24, role: 'Wicketkeeper Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 21, isOverseas: true, basePrice: 200, auctionPrice: 200, batBase: 79, bowlBase: 25, power: 84 },
    { name: 'Manish Pandey', nationality: 'India', age: 36, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 9, isOverseas: false, basePrice: 75, auctionPrice: 75, batBase: 74, bowlBase: 26 },
    { name: 'Mayank Markande', nationality: 'India', age: 28, role: 'Leg Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 11, isOverseas: false, basePrice: 30, auctionPrice: 30, batBase: 38, bowlBase: 72, spin: 75 },
  ],
  RR: [
    { name: 'Yashasvi Jaiswal', nationality: 'India', age: 24, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 64, isOverseas: false, basePrice: 200, auctionPrice: 1800, batBase: 89, bowlBase: 36, power: 87 },
    { name: 'Sanju Samson', nationality: 'India', age: 31, role: 'Wicketkeeper Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 11, isOverseas: false, basePrice: 200, auctionPrice: 1800, isCaptain: true, isWicketkeeper: true, batBase: 87, bowlBase: 24, power: 88 },
    { name: 'Nitish Rana', nationality: 'India', age: 32, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 27, isOverseas: false, basePrice: 150, auctionPrice: 420, batBase: 79, bowlBase: 54 },
    { name: 'Riyan Parag', nationality: 'India', age: 24, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 5, isOverseas: false, basePrice: 200, auctionPrice: 1400, batBase: 83, bowlBase: 62, power: 85 },
    { name: 'Dhruv Jurel', nationality: 'India', age: 25, role: 'Wicketkeeper Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 21, isOverseas: false, basePrice: 200, auctionPrice: 1400, batBase: 79, bowlBase: 24, power: 81 },
    { name: 'Shimron Hetmyer', nationality: 'West Indies', age: 29, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 189, isOverseas: true, basePrice: 200, auctionPrice: 1100, batBase: 81, bowlBase: 24, power: 91, death: 88 },
    { name: 'Wanindu Hasaranga', nationality: 'Sri Lanka', age: 28, role: 'Bowling All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 49, isOverseas: true, basePrice: 200, auctionPrice: 525, batBase: 66, bowlBase: 85, spin: 88 },
    { name: 'Jofra Archer', nationality: 'England', age: 30, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 22, isOverseas: true, basePrice: 200, auctionPrice: 1250, batBase: 50, bowlBase: 87, pace: 94, death: 85 },
    { name: 'Maheesh Theekshana', nationality: 'Sri Lanka', age: 25, role: 'Off Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 61, isOverseas: true, basePrice: 200, auctionPrice: 440, batBase: 36, bowlBase: 82, spin: 84 },
    { name: 'Sandeep Sharma', nationality: 'India', age: 32, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 3, isOverseas: false, basePrice: 100, auctionPrice: 400, batBase: 34, bowlBase: 82, pace: 77, death: 86 },
    { name: 'Tushar Deshpande', nationality: 'India', age: 30, role: 'Fast Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 96, isOverseas: false, basePrice: 100, auctionPrice: 650, batBase: 34, bowlBase: 79, pace: 84, death: 78 },
    { name: 'Shubham Dubey', nationality: 'India', age: 31, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 4, isOverseas: false, basePrice: 30, auctionPrice: 80, batBase: 72, bowlBase: 30, power: 80 },
    { name: 'Akash Madhwal', nationality: 'India', age: 32, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 5, isOverseas: false, basePrice: 30, auctionPrice: 120, batBase: 32, bowlBase: 76, pace: 82, death: 79 },
    { name: 'Fazalhaq Farooqi', nationality: 'Afghanistan', age: 25, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNumber: 5, isOverseas: true, basePrice: 200, auctionPrice: 200, batBase: 28, bowlBase: 80, pace: 83 },
    { name: 'Kumar Kartikeya', nationality: 'India', age: 28, role: 'Left-arm Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 26, isOverseas: false, basePrice: 30, auctionPrice: 30, batBase: 36, bowlBase: 73, spin: 76 },
  ],
  SRH: [
    { name: 'Travis Head', nationality: 'Australia', age: 32, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 62, isOverseas: true, basePrice: 200, auctionPrice: 1400, batBase: 90, bowlBase: 48, power: 94 },
    { name: 'Abhishek Sharma', nationality: 'India', age: 25, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 4, isOverseas: false, basePrice: 200, auctionPrice: 1400, batBase: 87, bowlBase: 64, power: 93, spin: 65 },
    { name: 'Ishan Kishan', nationality: 'India', age: 27, role: 'Wicketkeeper Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 32, isOverseas: false, basePrice: 200, auctionPrice: 1125, isWicketkeeper: true, batBase: 83, bowlBase: 24, power: 86 },
    { name: 'Nitish Kumar Reddy', nationality: 'India', age: 22, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast', jerseyNumber: 8, isOverseas: false, basePrice: 100, auctionPrice: 600, batBase: 80, bowlBase: 70, power: 82 },
    { name: 'Heinrich Klaasen', nationality: 'South Africa', age: 34, role: 'Wicketkeeper Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 45, isOverseas: true, basePrice: 200, auctionPrice: 2300, batBase: 91, bowlBase: 25, power: 95, death: 93 },
    { name: 'Abhinav Manohar', nationality: 'India', age: 31, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 22, isOverseas: false, basePrice: 30, auctionPrice: 320, batBase: 74, bowlBase: 30, power: 83 },
    { name: 'Pat Cummins', nationality: 'Australia', age: 32, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 30, isOverseas: true, basePrice: 200, auctionPrice: 1800, isCaptain: true, batBase: 60, bowlBase: 88, pace: 88, death: 84 },
    { name: 'Harshal Patel', nationality: 'India', age: 35, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast', jerseyNumber: 23, isOverseas: false, basePrice: 200, auctionPrice: 800, batBase: 52, bowlBase: 83, pace: 78, death: 88 },
    { name: 'Mohammed Shami', nationality: 'India', age: 35, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 11, isOverseas: false, basePrice: 200, auctionPrice: 1000, batBase: 36, bowlBase: 88, pace: 87, death: 83 },
    { name: 'Rahul Chahar', nationality: 'India', age: 26, role: 'Leg Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 28, isOverseas: false, basePrice: 100, auctionPrice: 320, batBase: 38, bowlBase: 79, spin: 82 },
    { name: 'Adam Zampa', nationality: 'Australia', age: 33, role: 'Leg Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 88, isOverseas: true, basePrice: 200, auctionPrice: 240, batBase: 34, bowlBase: 84, spin: 87 },
    { name: 'Jaydev Unadkat', nationality: 'India', age: 34, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNumber: 91, isOverseas: false, basePrice: 100, auctionPrice: 100, batBase: 40, bowlBase: 76, pace: 78 },
    { name: 'Kamindu Mendis', nationality: 'Sri Lanka', age: 27, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 21, isOverseas: true, basePrice: 75, auctionPrice: 75, batBase: 76, bowlBase: 64, spin: 66 },
    { name: 'Simarjeet Singh', nationality: 'India', age: 27, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 16, isOverseas: false, basePrice: 30, auctionPrice: 150, batBase: 30, bowlBase: 75, pace: 85 },
    { name: 'Atharva Taide', nationality: 'India', age: 25, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 14, isOverseas: false, basePrice: 30, auctionPrice: 30, batBase: 71, bowlBase: 35 },
  ],
  DC: [
    { name: 'KL Rahul', nationality: 'India', age: 33, role: 'Wicketkeeper Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 1, isOverseas: false, basePrice: 200, auctionPrice: 1400, isWicketkeeper: true, batBase: 88, bowlBase: 24, power: 82 },
    { name: 'Jake Fraser-McGurk', nationality: 'Australia', age: 23, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 23, isOverseas: true, basePrice: 200, auctionPrice: 900, batBase: 80, bowlBase: 28, power: 92 },
    { name: 'Faf du Plessis', nationality: 'South Africa', age: 41, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 13, isOverseas: true, basePrice: 200, auctionPrice: 200, batBase: 83, bowlBase: 28, power: 82 },
    { name: 'Abishek Porel', nationality: 'India', age: 23, role: 'Wicketkeeper Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 17, isOverseas: false, basePrice: 75, auctionPrice: 400, batBase: 77, bowlBase: 24, power: 80 },
    { name: 'Tristan Stubbs', nationality: 'South Africa', age: 25, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 30, isOverseas: true, basePrice: 200, auctionPrice: 1000, batBase: 84, bowlBase: 50, power: 90, death: 89 },
    { name: 'Axar Patel', nationality: 'India', age: 31, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 20, isOverseas: false, basePrice: 200, auctionPrice: 1650, isCaptain: true, batBase: 78, bowlBase: 86, spin: 87 },
    { name: 'Ashutosh Sharma', nationality: 'India', age: 27, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 28, isOverseas: false, basePrice: 30, auctionPrice: 380, batBase: 76, bowlBase: 32, power: 87, death: 86 },
    { name: 'Kuldeep Yadav', nationality: 'India', age: 31, role: 'Left-arm Spinner', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm wrist spin', jerseyNumber: 23, isOverseas: false, basePrice: 200, auctionPrice: 1325, batBase: 36, bowlBase: 89, spin: 92 },
    { name: 'Mitchell Starc', nationality: 'Australia', age: 35, role: 'Fast Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast', jerseyNumber: 56, isOverseas: true, basePrice: 200, auctionPrice: 1175, batBase: 46, bowlBase: 87, pace: 93, death: 84 },
    { name: 'T Natarajan', nationality: 'India', age: 34, role: 'Fast Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNumber: 44, isOverseas: false, basePrice: 200, auctionPrice: 1075, batBase: 28, bowlBase: 83, pace: 83, death: 87 },
    { name: 'Mukesh Kumar', nationality: 'India', age: 32, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 49, isOverseas: false, basePrice: 200, auctionPrice: 800, batBase: 30, bowlBase: 79, pace: 81, death: 80 },
    { name: 'Mohit Sharma', nationality: 'India', age: 37, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 18, isOverseas: false, basePrice: 50, auctionPrice: 220, batBase: 32, bowlBase: 78, pace: 76, death: 82 },
    { name: 'Karun Nair', nationality: 'India', age: 34, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 69, isOverseas: false, basePrice: 30, auctionPrice: 50, batBase: 75, bowlBase: 34 },
    { name: 'Sameer Rizvi', nationality: 'India', age: 22, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 10, isOverseas: false, basePrice: 30, auctionPrice: 95, batBase: 71, bowlBase: 32, power: 78 },
    { name: 'Dushmantha Chameera', nationality: 'Sri Lanka', age: 33, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 5, isOverseas: true, basePrice: 75, auctionPrice: 75, batBase: 34, bowlBase: 77, pace: 89 },
  ],
  PBKS: [
    { name: 'Prabhsimran Singh', nationality: 'India', age: 25, role: 'Wicketkeeper Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 84, isOverseas: false, basePrice: 100, auctionPrice: 400, isWicketkeeper: true, batBase: 80, bowlBase: 24, power: 86 },
    { name: 'Shreyas Iyer', nationality: 'India', age: 31, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 96, isOverseas: false, basePrice: 200, auctionPrice: 2675, isCaptain: true, batBase: 88, bowlBase: 32, power: 84 },
    { name: 'Josh Inglis', nationality: 'Australia', age: 30, role: 'Wicketkeeper Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 48, isOverseas: true, basePrice: 200, auctionPrice: 260, batBase: 82, bowlBase: 25, power: 85 },
    { name: 'Glenn Maxwell', nationality: 'Australia', age: 37, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 32, isOverseas: true, basePrice: 200, auctionPrice: 420, batBase: 82, bowlBase: 74, power: 92, spin: 76 },
    { name: 'Marcus Stoinis', nationality: 'Australia', age: 36, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 17, isOverseas: true, basePrice: 200, auctionPrice: 1100, batBase: 82, bowlBase: 71, power: 89, death: 84 },
    { name: 'Shashank Singh', nationality: 'India', age: 34, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 19, isOverseas: false, basePrice: 100, auctionPrice: 550, batBase: 81, bowlBase: 48, power: 85, death: 86 },
    { name: 'Nehal Wadhera', nationality: 'India', age: 25, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 6, isOverseas: false, basePrice: 30, auctionPrice: 420, batBase: 78, bowlBase: 38 },
    { name: 'Marco Jansen', nationality: 'South Africa', age: 25, role: 'Bowling All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNumber: 70, isOverseas: true, basePrice: 125, auctionPrice: 700, batBase: 64, bowlBase: 84, pace: 88 },
    { name: 'Arshdeep Singh', nationality: 'India', age: 26, role: 'Fast Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNumber: 2, isOverseas: false, basePrice: 200, auctionPrice: 1800, batBase: 34, bowlBase: 88, pace: 86, death: 90 },
    { name: 'Yuzvendra Chahal', nationality: 'India', age: 35, role: 'Leg Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 3, isOverseas: false, basePrice: 200, auctionPrice: 1800, batBase: 28, bowlBase: 88, spin: 92 },
    { name: 'Lockie Ferguson', nationality: 'New Zealand', age: 34, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 69, isOverseas: true, basePrice: 200, auctionPrice: 200, batBase: 34, bowlBase: 82, pace: 95 },
    { name: 'Harpreet Brar', nationality: 'India', age: 30, role: 'Left-arm Spinner', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 95, isOverseas: false, basePrice: 30, auctionPrice: 150, batBase: 55, bowlBase: 77, spin: 78 },
    { name: 'Vyshak Vijaykumar', nationality: 'India', age: 28, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium-fast', jerseyNumber: 12, isOverseas: false, basePrice: 30, auctionPrice: 180, batBase: 36, bowlBase: 76, pace: 81 },
    { name: 'Priyansh Arya', nationality: 'India', age: 24, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 18, isOverseas: false, basePrice: 30, auctionPrice: 380, batBase: 75, bowlBase: 30, power: 82 },
    { name: 'Yash Thakur', nationality: 'India', age: 27, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 11, isOverseas: false, basePrice: 30, auctionPrice: 160, batBase: 32, bowlBase: 75, pace: 82, death: 78 },
  ],
  GT: [
    { name: 'Shubman Gill', nationality: 'India', age: 26, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 77, isOverseas: false, basePrice: 200, auctionPrice: 1650, isCaptain: true, batBase: 90, bowlBase: 28, power: 84 },
    { name: 'Jos Buttler', nationality: 'England', age: 35, role: 'Wicketkeeper Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 63, isOverseas: true, basePrice: 200, auctionPrice: 1575, isWicketkeeper: true, batBase: 89, bowlBase: 24, power: 91, death: 88 },
    { name: 'Sai Sudharsan', nationality: 'India', age: 24, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 66, isOverseas: false, basePrice: 200, auctionPrice: 850, batBase: 86, bowlBase: 30, power: 79 },
    { name: 'Glenn Phillips', nationality: 'New Zealand', age: 29, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 23, isOverseas: true, basePrice: 200, auctionPrice: 200, batBase: 81, bowlBase: 63, power: 89 },
    { name: 'Shahrukh Khan', nationality: 'India', age: 30, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 35, isOverseas: false, basePrice: 100, auctionPrice: 400, batBase: 75, bowlBase: 38, power: 87, death: 83 },
    { name: 'Rahul Tewatia', nationality: 'India', age: 32, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 9, isOverseas: false, basePrice: 100, auctionPrice: 400, batBase: 77, bowlBase: 64, power: 85, death: 88 },
    { name: 'Washington Sundar', nationality: 'India', age: 26, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 5, isOverseas: false, basePrice: 200, auctionPrice: 320, batBase: 72, bowlBase: 79, spin: 81 },
    { name: 'Rashid Khan', nationality: 'Afghanistan', age: 27, role: 'Leg Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 19, isOverseas: true, basePrice: 200, auctionPrice: 1800, batBase: 66, bowlBase: 94, power: 84, spin: 96 },
    { name: 'Kagiso Rabada', nationality: 'South Africa', age: 30, role: 'Fast Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 25, isOverseas: true, basePrice: 200, auctionPrice: 1075, batBase: 40, bowlBase: 88, pace: 92, death: 86 },
    { name: 'Mohammed Siraj', nationality: 'India', age: 31, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 73, isOverseas: false, basePrice: 200, auctionPrice: 1225, batBase: 34, bowlBase: 85, pace: 89, death: 80 },
    { name: 'Prasidh Krishna', nationality: 'India', age: 29, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 24, isOverseas: false, basePrice: 200, auctionPrice: 950, batBase: 30, bowlBase: 81, pace: 88 },
    { name: 'R Sai Kishore', nationality: 'India', age: 29, role: 'Left-arm Spinner', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 99, isOverseas: false, basePrice: 75, auctionPrice: 200, batBase: 46, bowlBase: 80, spin: 83 },
    { name: 'Sherfane Rutherford', nationality: 'West Indies', age: 27, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 50, isOverseas: true, basePrice: 150, auctionPrice: 260, batBase: 77, bowlBase: 44, power: 88 },
    { name: 'Ishant Sharma', nationality: 'India', age: 37, role: 'Medium Pacer', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 97, isOverseas: false, basePrice: 75, auctionPrice: 75, batBase: 30, bowlBase: 76, pace: 82 },
    { name: 'Anuj Rawat', nationality: 'India', age: 26, role: 'Wicketkeeper Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 12, isOverseas: false, basePrice: 30, auctionPrice: 30, batBase: 70, bowlBase: 24 },
  ],
  LSG: [
    { name: 'Rishabh Pant', nationality: 'India', age: 28, role: 'Wicketkeeper Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm medium', jerseyNumber: 17, isOverseas: false, basePrice: 200, auctionPrice: 2700, isCaptain: true, isWicketkeeper: true, batBase: 88, bowlBase: 24, power: 91, death: 87 },
    { name: 'Mitchell Marsh', nationality: 'Australia', age: 34, role: 'All-rounder', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 8, isOverseas: true, basePrice: 200, auctionPrice: 340, batBase: 84, bowlBase: 71, power: 91 },
    { name: 'Nicholas Pooran', nationality: 'West Indies', age: 30, role: 'Wicketkeeper Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 29, isOverseas: true, basePrice: 200, auctionPrice: 2100, batBase: 89, bowlBase: 24, power: 95, death: 91 },
    { name: 'Aiden Markram', nationality: 'South Africa', age: 31, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 4, isOverseas: true, basePrice: 200, auctionPrice: 200, batBase: 82, bowlBase: 55, power: 80 },
    { name: 'David Miller', nationality: 'South Africa', age: 36, role: 'Batter', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 10, isOverseas: true, basePrice: 150, auctionPrice: 750, batBase: 83, bowlBase: 26, power: 90, death: 90 },
    { name: 'Ayush Badoni', nationality: 'India', age: 26, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 3, isOverseas: false, basePrice: 100, auctionPrice: 400, batBase: 78, bowlBase: 42, power: 79 },
    { name: 'Abdul Samad', nationality: 'India', age: 24, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 1, isOverseas: false, basePrice: 30, auctionPrice: 420, batBase: 75, bowlBase: 36, power: 88, death: 83 },
    { name: 'Shahbaz Ahmed', nationality: 'India', age: 31, role: 'All-rounder', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm orthodox', jerseyNumber: 21, isOverseas: false, basePrice: 100, auctionPrice: 240, batBase: 67, bowlBase: 75, spin: 77 },
    { name: 'Ravi Bishnoi', nationality: 'India', age: 25, role: 'Leg Spinner', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm leg break', jerseyNumber: 56, isOverseas: false, basePrice: 200, auctionPrice: 1100, batBase: 34, bowlBase: 86, spin: 89 },
    { name: 'Mayank Yadav', nationality: 'India', age: 23, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 15, isOverseas: false, basePrice: 200, auctionPrice: 1100, batBase: 28, bowlBase: 84, pace: 97, death: 81 },
    { name: 'Avesh Khan', nationality: 'India', age: 29, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 6, isOverseas: false, basePrice: 200, auctionPrice: 975, batBase: 32, bowlBase: 81, pace: 86, death: 82 },
    { name: 'Mohsin Khan', nationality: 'India', age: 27, role: 'Fast Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm fast-medium', jerseyNumber: 47, isOverseas: false, basePrice: 100, auctionPrice: 400, batBase: 34, bowlBase: 82, pace: 86, death: 83 },
    { name: 'Akash Deep', nationality: 'India', age: 29, role: 'Fast Bowler', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium', jerseyNumber: 14, isOverseas: false, basePrice: 100, auctionPrice: 800, batBase: 38, bowlBase: 79, pace: 84 },
    { name: 'Shamar Joseph', nationality: 'West Indies', age: 26, role: 'Fast Bowler', battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast', jerseyNumber: 70, isOverseas: true, basePrice: 75, auctionPrice: 75, batBase: 36, bowlBase: 78, pace: 91 },
    { name: 'Himmat Singh', nationality: 'India', age: 29, role: 'Batter', battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off break', jerseyNumber: 24, isOverseas: false, basePrice: 30, auctionPrice: 30, batBase: 71, bowlBase: 35 },
  ],
};

export function preparePlayerInsertValues(ownerUserId: number, item: RosterSeedItem) {
  const attributes = buildAttributes(item);
  const rating = computeOverallRating(item.role, attributes);
  return {
    ownerUserId,
    name: item.name,
    photoUrl: '',
    nationality: item.nationality,
    age: item.age,
    role: item.role,
    battingStyle: item.battingStyle,
    bowlingStyle: item.bowlingStyle,
    jerseyNumber: item.jerseyNumber,
    isOverseas: item.isOverseas,
    basePrice: item.basePrice,
    auctionPrice: item.auctionPrice,
    rating,
    attributesJson: attributes,
    careerNote: 'Historical career statistics unavailable — editable simulation profile',
  };
}
