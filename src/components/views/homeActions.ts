import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BookOpen, ChefHat, CookingPot, PackageOpen, ShoppingBasket, UsersRound, Utensils } from 'lucide-react';
import { FruitMachineIcon } from '../FruitMachineIcon';

export type HomeDestination = number | 'ai-chef' | 'recipe-boxes';

export interface HomeAction {
  key: string;
  title: string;
  description: string;
  photo: string;
  destination: HomeDestination;
  icon: LucideIcon | ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  wash: string;
  iconPlate: string;
  accentBadge: string;
  imagePosition?: string;
}

export const HOME_ACTIONS: HomeAction[] = [
  {
    key: 'spin',
    title: 'Spin for dinner',
    description: "Let the machine choose tonight's meal",
    photo: '/photos/w_veg_couscous.webp',
    destination: 0,
    icon: FruitMachineIcon,
    wash: 'from-black/80 via-black/28 to-transparent',
    iconPlate: 'bg-[#fff6df] text-[#164234] ring-[#d2a85e]/75',
    accentBadge: 'bg-tomato text-white',
    imagePosition: 'object-center',
  },
  {
    key: 'vote',
    title: 'Vote together',
    description: 'Settle dinner as a household',
    photo: '/photos/w_chicken_fajitas.webp',
    destination: 3,
    icon: UsersRound,
    wash: 'from-black/55 via-transparent to-transparent',
    iconPlate: 'bg-tomato text-white ring-tomato/20',
    accentBadge: 'bg-tomato-soft text-tomato',
    imagePosition: 'object-center',
  },
  {
    key: 'ai-chef',
    title: 'AI Chef',
    description: 'Make something brilliant from your kitchen',
    photo: '/photos/w_beef_wellington.webp',
    destination: 'ai-chef',
    icon: ChefHat,
    wash: 'from-black/35 to-transparent',
    iconPlate: 'bg-white/95 text-[#9d2c19] ring-black/10',
    accentBadge: 'bg-tomato-soft text-tomato',
  },
  {
    key: 'recipes',
    title: 'Recipes',
    description: 'Your saved dishes and world favourites',
    photo: '/photos/w_shakshuka.webp',
    destination: 5,
    icon: BookOpen,
    wash: 'from-black/35 to-transparent',
    iconPlate: 'bg-white/95 text-[#2c593c] ring-black/10',
    accentBadge: 'bg-sage-soft text-sage',
  },
  {
    key: 'shopping',
    title: 'Shopping list',
    description: 'Everything you need in one place',
    photo: '/photos/w_biryani.webp',
    destination: 6,
    icon: ShoppingBasket,
    wash: 'from-black/35 to-transparent',
    iconPlate: 'bg-white/95 text-[#8f5b0c] ring-black/10',
    accentBadge: 'bg-saffron-soft text-saffron',
  },
  {
    key: 'pantry',
    title: 'Kitchen pantry',
    description: 'Fridge, cupboard, freezer & receipt scan',
    photo: '/photos/w_chana_masala.webp',
    destination: 2,
    icon: CookingPot,
    wash: 'from-black/35 to-transparent',
    iconPlate: 'bg-white/95 text-[#2c593c] ring-black/10',
    accentBadge: 'bg-sage-soft text-sage',
  },
  {
    key: 'takeaway',
    title: 'Takeaway',
    description: 'Spin your local favourites',
    photo: '/photos/w_smash_burger.webp',
    destination: 1,
    icon: Utensils,
    wash: 'from-black/35 to-transparent',
    iconPlate: 'bg-white/95 text-[#9d2c19] ring-black/10',
    accentBadge: 'bg-tomato-soft text-tomato',
  },
  {
    key: 'recipe-boxes',
    title: 'Recipe boxes',
    description: 'Compare Gousto, HelloFresh and more',
    photo: '/photos/w_banh_mi.webp',
    destination: 'recipe-boxes',
    icon: PackageOpen,
    wash: 'from-black/35 to-transparent',
    iconPlate: 'bg-white/95 text-[#0f5e56] ring-black/10',
    accentBadge: 'bg-sage-soft text-sage',
  },
];
