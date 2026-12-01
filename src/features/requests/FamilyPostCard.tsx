/**
 * SCR-M01 item 6a · "A volunteer posted a request with your number" (US-V04, Q-080). One row per request a volunteer
 * posted with this member's verified number that nobody took over yet (group, place) → "This is my request"
 * (`requests.claimFamilyPost`), the toast, then SCR-M03 of the request. Home shows it only while
 * `features.volunteerPost` is on and the member's number is verified; nothing to take over → nothing shown.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation, useQuery } from 'convex/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Text, useLanguage, useToast } from '@/components';
import { requestLine } from '@/features/alerts/words';
import { errorMessage, errorText } from '@/lib/errors';

export function FamilyPostCard() {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const posts = useQuery(api.requests.familyPosts, {});
  const claim = useMutation(api.requests.claimFamilyPost);
  const [taking, setTaking] = useState<Id<'requests'> | null>(null);
  if (!posts || posts.length === 0) return null;

  const take = async (requestId: Id<'requests'>) => {
    setTaking(requestId);
    try {
      await claim({ requestId });
      toast.show(t('volunteerPost.claimed'));
      router.push({ pathname: '/request/[id]', params: { id: requestId } });
    } catch (error) {
      toast.show(errorText(errorMessage(error), t, language));
    } finally {
      setTaking(null);
    }
  };

  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <Text variant="heading" accessibilityRole="header">
        {t('volunteerPost.claimTitle')}
      </Text>
      <Text tone="muted">{t('volunteerPost.claimBody')}</Text>
      {posts.map((post) => (
        <View key={post.requestId} className="gap-s2 border-t border-line pt-s3">
          <Text variant="bodyStrong">{requestLine(post, post.place[language] || post.area[language], t)}</Text>
          <Button
            label={t('volunteerPost.claim')}
            size="sm"
            loading={taking === post.requestId}
            disabled={taking !== null}
            onPress={() => void take(post.requestId)}
          />
        </View>
      ))}
    </View>
  );
}
