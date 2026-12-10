import React from 'react';
import type { Garden } from '../types';
import type { TreeLocation } from '../services/roomStorageService';
import { ModuleAssistant } from './ModuleAssistant';
export const TreeCareAssistant: React.FC<{ garden: Garden; tree?: TreeLocation }> = (props) => <ModuleAssistant module="care" {...props} />;
