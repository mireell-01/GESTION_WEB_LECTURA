import { PoliticaPrivacidad } from '@/features/iam/PoliticaPrivacidad';
import { MarcoPublico } from '@/shared/ui';

export const metadata = { title: 'Política de privacidad' };

export default function PrivacidadPage() {
  return (
    <MarcoPublico ancho>
      <PoliticaPrivacidad />
    </MarcoPublico>
  );
}
