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
    wash: 'from-[#102e25]/98 via-[#174535]/87 to-[#174535]/35',
    iconPlate: 'bg-[#fff4d7] text-[#164234] ring-[#d2a85e]/70',
    imagePosition: 'object-center',
  },
  {
    key: 'vote',
    title: 'Vote together',
    description: 'Settle dinner as a household',
    photo: '/photos/w_chicken_fajitas.webp',
    destination: 3,
    icon: UsersRound,
    wash: 'from-[#63251f]/96 via-[#9d3f31]/79 to-[#9d3f31]/30',
    iconPlate: 'bg-white/18 text-white ring-white/30',
    imagePosition: 'object-center',
  },
  {
    key: 'ai-chef',
    title: 'AI Chef',
    description: 'Make something brilliant from your kitchen',
    photo: '/photos/w_beef_wellington.webp',
    destination: 'ai-chef',
    icon: ChefHat,
    wash: 'from-[#53231b]/97 via-[#8a3929]/78 to-[#8a3929]/27',
    iconPlate: 'bg-[#fff2dc]/18 text-white ring-white/25',
  },
  {
    key: 'recipes',
    title: 'Recipes',
    description: 'Your saved dishes and world favourites',
    photo: '/photos/w_shakshuka.webp',
    destination: 5,
    icon: BookOpen,
    wash: 'from-[#243d2b]/97 via-[#3f6948]/78 to-[#3f6948]/26',
    iconPlate: 'bg-white/17 text-white ring-white/25',
  },
  {
    key: 'shopping',
    title: 'Shopping list',
    description: 'Everything you need in one place',
    photo: '/photos/w_biryani.webp',
    destination: 6,
    icon: ShoppingBasket,
    wash: 'from-[#6c4318]/97 via-[#9e6d28]/77 to-[#9e6d28]/25',
    iconPlate: 'bg-white/17 text-white ring-white/25',
  },
  {
    key: 'pantry',
    title: 'Kitchen pantry',
    description: 'See what is fresh, stocked or running low',
    photo: '/photos/w_chana_masala.webp',
    destination: 2,
    icon: CookingPot,
    wash: 'from-[#2d3926]/97 via-[#57633a]/78 to-[#57633a]/25',
    iconPlate: 'bg-white/17 text-white ring-white/25',
  },
  {
    key: 'takeaway',
    title: 'Takeaway',
    description: 'Spin your local favourites',
    photo: '/photos/w_smash_burger.webp',
    destination: 1,
    icon: Utensils,
    wash: 'from-[#4d241d]/97 via-[#7d392d]/78 to-[#7d392d]/25',
    iconPlate: 'bg-white/17 text-white ring-white/25',
  },
  {
    key: 'recipe-boxes',
    title: 'Recipe boxes',
    description: 'Compare Gousto, HelloFresh and more',
    photo: '/photos/w_banh_mi.webp',
    destination: 'recipe-boxes',
    icon: PackageOpen,
    wash: 'from-[#263b38]/97 via-[#47635c]/78 to-[#47635c]/25',
    iconPlate: 'bg-white/17 text-white ring-white/25',
  },
];
