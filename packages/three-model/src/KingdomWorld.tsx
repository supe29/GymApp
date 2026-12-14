// Shared entry point of the Campaign's 3D kingdom diorama, for the same
// reason and in the same way as ./BodyModel.tsx.
import type { ComponentType } from 'react';
import { Platform } from 'react-native';

import type { KingdomWorldProps } from './kingdom/kingdomTypes';

/* eslint-disable @typescript-eslint/no-require-imports */
const KingdomWorld: ComponentType<KingdomWorldProps> =
  Platform.OS === 'web'
    ? (require('./kingdom/web/KingdomWorld.web').default as ComponentType<KingdomWorldProps>)
    : (require('./kingdom/native/KingdomWorld.native').default as ComponentType<KingdomWorldProps>);
/* eslint-enable @typescript-eslint/no-require-imports */

export default KingdomWorld;
