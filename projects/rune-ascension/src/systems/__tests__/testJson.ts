import { bigintReplacer } from '../../utils/bigNum';

/** JSON.stringify that writes bigints as digit strings, the way real saves do. */
export const json = (value: unknown): string => JSON.stringify(value, bigintReplacer);
