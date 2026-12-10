import React from 'react';
import {isModuleLoadError,recoverModuleInBrowser} from '../services/moduleRecovery';

/** A chunk unavailable offline must not take down the garden or navigation. */
export class FeatureBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean;error:unknown }> {
  declare props: { children: React.ReactNode };
  state: {failed:boolean;error:unknown} = { failed: false,error:null };
  static getDerivedStateFromError(error:unknown) { return { failed: true,error }; }
  componentDidCatch(error:unknown){recoverModuleInBrowser(error);}
  render() {
    if (this.state.failed) return <div role="alert" className="m-4 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-slate-900">Chưa mở được chức năng này</h2>
      <p className="mt-2 text-base text-slate-600">{isModuleLoadError(this.state.error)?(['localhost','127.0.0.1','[::1]'].includes(window.location.hostname)?'Chưa tải được tệp ứng dụng. Kiểm tra máy chủ localhost đang chạy rồi tải lại.':'Bản ứng dụng vừa thay đổi hoặc phần này chưa được tải khi mất mạng. Kết nối mạng rồi tải lại để lấy bản mới.'):'Chức năng gặp lỗi khi mở. Hãy tải lại app; nếu vẫn lỗi, chuyển về Vườn để tiếp tục.'} Số đo đã lưu vẫn được giữ nguyên.</p>
      <button type="button" onClick={() => window.location.reload()} className="cdg-secondary-button mt-4">Tải lại app</button>
    </div>;
    return this.props.children;
  }
}
