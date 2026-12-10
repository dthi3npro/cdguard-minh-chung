import React from 'react';
import { House, MessageCircle, Trees, Grid2X2, ChartNoAxesCombined } from 'lucide-react';

export type TabType = 'overview' | 'trends' | 'alerts' | 'ai_assistant' | 'remediation' | 'gardens' | 'extensions' | 'garden_settings' | 'photo' | 'crs_management' | 'care_management';

interface BottomNavProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  hasUnreadAlert?: boolean;
  assistantActive?:boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onTabChange, hasUnreadAlert = false, assistantActive=false }) => {
  const active = assistantActive?'ai_assistant':['crs_management','care_management'].includes(activeTab) ? 'overview' : ['alerts','device','ai_analysis'].includes(activeTab) ? 'trends' : activeTab === 'garden_settings' ? 'gardens' : ['remediation', 'photo'].includes(activeTab) ? 'extensions' : activeTab;
  const tabs = [
    { id: 'overview' as TabType, label: 'Hôm nay', icon: House },
    { id: 'gardens' as TabType, label: 'Vườn', icon: Trees },
    { id: 'trends' as TabType, label: 'Theo dõi vườn', icon: ChartNoAxesCombined },
    { id: 'ai_assistant' as TabType, label: 'Trợ lý', icon: MessageCircle },
    { id: 'extensions' as TabType, label: 'Tiện ích', icon: Grid2X2, badge: hasUnreadAlert },
  ];
  return (
    <nav className="cdg-bottom-nav fixed bottom-0 left-0 right-0 z-30" aria-label="Điều hướng chính">
      <div className="mx-auto grid max-w-xl grid-cols-5 gap-1 px-2 pt-2">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = active === tab.id;
          return (
            <button type="button" key={tab.id} data-guide={`nav-${tab.id}`} aria-current={isActive ? 'page' : undefined}
              onClick={() => onTabChange(tab.id)} className={`cdg-nav-item ${isActive ? 'is-active' : ''}`}>
              <span className="cdg-nav-icon"><Icon size={22} strokeWidth={isActive ? 2.3 : 1.7} />
                {tab.badge && <span className="absolute right-1 top-0.5 h-2 w-2 rounded-full bg-[#dc854d] ring-2 ring-white" aria-label="Có thông báo mới" />}
              </span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
