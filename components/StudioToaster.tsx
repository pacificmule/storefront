'use client';

import { Check, X } from 'lucide-react';
import { Toaster } from 'sonner';

export function StudioToaster() {
  return (
    <Toaster
      theme="dark"
      position="top-center"
      offset={28}
      mobileOffset={16}
      gap={12}
      visibleToasts={3}
      closeButton
      toastOptions={{ duration: 4600 }}
      icons={{
        success: (
          <span className="studio-toast-icon">
            <Check size={11} strokeWidth={2.8} />
          </span>
        ),
        error: null,
        close: <X size={11} strokeWidth={2.6} />,
      }}
    />
  );
}
