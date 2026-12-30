/** 内蔵サンプルの一覧。絵は npm run samples で public/samples/ に書き出したものを使うので、作画コードはアプリに含まれない */
import type { SampleArt } from './art.ts';
import { foxArt } from './fox.ts';
import { sheep } from './sheep.ts';
import { whaleArt } from './whale.ts';

export const SAMPLES: SampleArt[] = [sheep, foxArt, whaleArt];
