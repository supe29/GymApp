// Shared entry point of the Phase 18 avatar world, for the same reason and in
// the same way as ./KingdomWorld.tsx.
import type { ComponentType } from 'react';
import { Platform } from 'react-native';

import type { AvatarWorldProps } from './world/worldTypes';

/* eslint-disable @typescript-eslint/no-require-imports */
const AvatarWorld: ComponentType<AvatarWorldProps> =
  Platform.OS === 'web'
    ? (require('./world/web/AvatarWorld.web').default as ComponentType<AvatarWorldProps>)
    : (require('./world/native/AvatarWorld.native').default as ComponentType<AvatarWorldProps>);
/* eslint-enable @typescript-eslint/no-require-imports */

export default AvatarWorld;
