/**
 * Both map screens, as one web chunk: Metro moves code that two lazy chunks share into the start-up bundle, and the
 * map's own code must never go there (specs §7.1). Import the screens only through this file.
 */
export { DonorMapScreen } from './DonorMapScreen';
export { RequestMapScreen } from './RequestMapScreen';
