export interface Bouquet {
  id: string;
  title: string;
  subtitle: string;
  price: number;
  section: 'hero' | 'catalog';
  image: string;
  accentColor: string;
  composition: string;
  size: string;
}

export interface ShopSettings {
  brandName: string;
  brandSub: string;
  geoLine: string;
  hoursTitle: string;
  hoursDesc: string;
  guaranteeTitle: string;
  guaranteeDesc: string;
  studios: string[];
  telegramChannelUrl: string;
  telegramChannelHandle: string;
  managerPrimaryHandle: string;
  managerPrimaryLabel: string;
  managerSecondaryHandle: string;
  managerSecondaryLabel: string;
}

export interface CartItem {
  bouquet: Bouquet;
  quantity: number;
}

export type SectionId = 'home' | 'bouquets' | 'order' | 'telegram';
