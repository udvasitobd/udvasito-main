/**
 * A text link. On the web it is a real `<a href>` (open in a new tab, copy the address) that still moves inside the
 * app without a reload; an outside address (`https:`, `mailto:`) opens in the browser or the mail app. Underlined, so
 * it never relies on colour alone (§1.3.1), and at least 48 dp tall with its padding (§1.3.5).
 */
import { Link, type Href } from 'expo-router';

import { cn } from '@/lib/cn';

import { Text, type AppTextProps } from './Text';

type Props = Omit<AppTextProps, 'tone' | 'variant'> & { href: Href; variant?: 'body' | 'bodyStrong' };

export function TextLink({ href, className, variant = 'body', ...rest }: Props) {
  return (
    <Link href={href} asChild>
      <Text variant={variant} tone="brand" className={cn('min-h-touch py-s3 underline', className)} {...rest} />
    </Link>
  );
}
