import { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';

import { ClassSession } from '@/features/class-session/types';
import { Term } from '@/features/term/types';
import { pushParam } from '@/utils/search-params';

import ClassSessionSelector from '@/components/features/class-session/class-session-selector';
import TermSelector from '@/components/features/term/term-selector';

interface TermAndClassSessionSelectorProps {
  termProps: {
    terms: Term[];
    value: string;
  };
  csProps: {
    classSessions: ClassSession[];
    value: string;
  };
  router: AppRouterInstance;
}

export function TermAndClassSessionSelector({
  termProps,
  csProps,
  router,
}: TermAndClassSessionSelectorProps) {
  return (
    <div>
      <TermSelector
        terms={termProps.terms}
        value={termProps.value || undefined}
        onValueChange={(termId) => {
          // A month and class belong to a term; drop stale selections with it.
          const params = new URLSearchParams(window.location.search);
          params.delete('month');
          params.delete('classSessionId');
          params.set('termId', termId);
          router.push(`?${params.toString()}`);
        }}
      />
      <ClassSessionSelector
        classSessions={csProps.classSessions}
        value={csProps.value}
        onValueChange={(classSessionId) =>
          pushParam({ key: 'classSessionId', value: classSessionId, router })
        }
      />
    </div>
  );
}
