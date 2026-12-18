import { ChartLine } from 'lucide-react';
import { EmptyState } from '../../ui/EmptyState';
import { Screen } from '../../ui/Screen';

export function ProgressScreen() {
  return (
    <Screen title="Progressi">
      <EmptyState icon={<ChartLine className="size-7" />} title="Ancora nessun dato">
        Peso, calorie e macro compariranno qui dopo qualche giorno di registrazioni. I giorni senza dati non contano
        come zero.
      </EmptyState>
    </Screen>
  );
}
