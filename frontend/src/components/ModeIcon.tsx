import {
  Briefcase,
  Clapperboard,
  Code2,
  Film,
  GraduationCap,
  Image,
  Linkedin,
  Scissors,
  Sparkles,
} from 'lucide-react';
import type { AIModeConfig } from '../types';

interface ModeIconProps {
  name: AIModeConfig['icon'];
  className?: string;
}

export function ModeIcon({ name, className = 'w-4 h-4' }: ModeIconProps) {
  switch (name) {
    case 'Code2':
      return <Code2 className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'Linkedin':
      return <Linkedin className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Image':
      return <Image className={className} />;
    case 'Film':
      return <Film className={className} />;
    case 'Scissors':
      return <Scissors className={className} />;
    case 'Clapperboard':
      return <Clapperboard className={className} />;
    case 'Sparkles':
    default:
      return <Sparkles className={className} />;
  }
}
