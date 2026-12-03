import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface CheckoutState {
  selectedAddress: any | null;
  deliveryMethod: 'shipping' | 'express' | null;
  deliveryFee: number;
  distance: number | null;
  setCheckoutData: (data: Partial<CheckoutState>) => void;
  resetCheckout: () => void;
}

export const useCheckoutStore = create<CheckoutState>()(persist((set) => ({
  selectedAddress: null,
  deliveryMethod: null,
  deliveryFee: 0,
  distance: null,
  setCheckoutData: (data) => set((state) => ({ ...state, ...data })),
  resetCheckout: () => set({ selectedAddress: null, deliveryMethod: null, deliveryFee: 0, distance: null })
}), {
  name: 'checkout-delivery-selection',
  storage: createJSONStorage(() => sessionStorage),
  partialize: ({ selectedAddress, deliveryMethod }) => ({
    selectedAddress: selectedAddress && {
      id: selectedAddress.id,
      user_id: selectedAddress.user_id,
    },
    deliveryMethod,
  }),
}));
