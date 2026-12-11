/**
 * A text link. On the web it is a real `<a href>` (open in a new tab, copy the address) that still moves inside the
 * app without a reload; an outside address (`https:`, `mailto:`) opens in the browser or the mail app. Underlined, so
 * it never relies on colour alone (§1.3.1), and at least 48 dp tall with its padding (§1.3.5). Use this instead of
 * `role="link"` with `onPress`: on the web the Enter key only works on a real link (Q-005).
 */
import { Link, type Href } from 'expo-router';

import { cn } from '@/lib/cn';

import { Text, type AppTextProps } from './Text';

type Props = Omit<AppTextProps, 'tone' | 'variant'> & {
  href: Href;
  variant?: 'body' | 'bodyStrong';
  tone?: 'brand' | 'inverse';
  /** Takes the place of this page, so Back doesn't return to it. */
  replace?: boolean;
};

export function TextLink({ href, className, variant = 'body', tone = 'brand', replace = false, ...rest }: Props) {
  return (
    <Link href={href} replace={replace} asChild>
      <Text variant={variant} tone={tone} className={cn('min-h-touch py-s3 underline', className)} {...rest} />
    </Link>
  );
}
