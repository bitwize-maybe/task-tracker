import React from 'react';

const paths = {
  logo: 'M12 2.5 4 7v10l8 4.5 8-4.5V7L12 2.5ZM4 7l8 4.5L20 7M12 11.5v10M8 4.75l8 4.5',
  board: 'M3 5h18v14H3zM9 5v14m6-14v14',
  mine: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  archive: 'M5 8v12h14V8M3 4h18v4H3zM10 12h4',
  users: 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m10-13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm8 13v-2a4 4 0 0 0-3-3.87M16 4.63a3.5 3.5 0 0 1 0 6.78',
  shield: 'M12 22s7-3.5 7-10V5l-7-3-7 3v7c0 6.5 7 10 7 10Zm-3-10 2 2 4-4',
  menu: 'M4 5h16v14H4zM9 5v14',
  exit: 'M10 17l5-5-5-5m5 5H3m9-8h8v16h-8',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  close: 'm6 6 12 12M6 18 18 6',
  plus: 'M12 5v14M5 12h14',
};

export type IconName = keyof typeof paths;

export default function Icon({ name }: { name: IconName }) {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
