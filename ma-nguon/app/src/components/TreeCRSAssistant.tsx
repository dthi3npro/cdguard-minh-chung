import React from 'react';
import type { Garden } from '../types';
import type { TreeLocation } from '../services/roomStorageService';
import { ModuleAssistant } from './ModuleAssistant';
export const TreeCRSAssistant: React.FC<{ garden: Garden; tree?: TreeLocation; standingWater?:boolean; onApplyStandingWater?:(value:boolean)=>void }> = (props) => <ModuleAssistant module="crs" {...props} />;
