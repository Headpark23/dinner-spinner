import { orderLinks } from './takeaways';

export interface TakeawayOrderOption {
  id: 'direct' | 'justeat' | 'deliveroo' | 'ubereats';
  name: string;
  badge: string;
  deliveryFee: string;
  serviceFee: string;
  typicalMinimum: string;
  tip: string;
  href: string | null;
  ctaLabel: string;
}

/**
 * Public UK delivery fee & order minimum guide for ordering a takeaway.
 * Uses public platform fee ranges and deep links ONLY — never scrapes live menus or prices.
 */
export function buildCheapestOrderGuide(spot?: {
  name: string;
  address?: string;
  phone?: string;
  website?: string;
  lat?: number;
  lon?: number;
} | null): TakeawayOrderOption[] {
  const links = spot ? orderLinks(spot) : null;
  const directHref = spot?.website
    ? spot.website
    : spot?.phone
      ? `tel:${spot.phone.replace(/[^\d+]/g, '')}`
      : null;

  return [
    {
      id: 'direct',
      name: spot ? `Direct from ${spot.name}` : 'Order direct from the restaurant',
      badge: 'Usually cheapest',
      deliveryFee: '£0–£2.50 (or free collection)',
      serviceFee: '£0',
      typicalMinimum: '£10–£15',
      tip: 'No app commission — menu prices are often 10–20% cheaper than delivery apps.',
      href: directHref,
      ctaLabel: spot?.website ? 'Restaurant site' : spot?.phone ? 'Call direct' : 'Check direct',
    },
    {
      id: 'justeat',
      name: 'Just Eat',
      badge: 'Broadest UK local list',
      deliveryFee: '£1.99–£3.99',
      serviceFee: '£0.99–£1.99',
      typicalMinimum: '£10–£15',
      tip: 'Check Deals for any live Just Eat vouchers and Tuesday local discounts.',
      href: links ? links.justEat : 'https://www.just-eat.co.uk/',
      ctaLabel: 'Open Just Eat',
    },
    {
      id: 'deliveroo',
      name: 'Deliveroo',
      badge: 'Fastest tracking',
      deliveryFee: '£1.99–£4.49',
      serviceFee: '5–10% (capped ~£3.99)',
      typicalMinimum: '£10–£15',
      tip: 'Amazon Prime includes Deliveroo Plus Silver (free delivery on eligible £15+ orders).',
      href: links ? links.deliveroo : 'https://deliveroo.co.uk/',
      ctaLabel: 'Open Deliveroo',
    },
    {
      id: 'ubereats',
      name: 'Uber Eats',
      badge: 'Frequent account promos',
      deliveryFee: '£1.49–£4.49',
      serviceFee: '~10% (capped ~£3.99)',
      typicalMinimum: '£10–£15',
      tip: 'Worth checking if you have a targeted % off promo in the Uber Eats app.',
      href: links ? links.uberEats : 'https://www.ubereats.com/gb',
      ctaLabel: 'Open Uber Eats',
    },
  ];
}
