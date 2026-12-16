import { AboutSection } from '../components/landing/AboutSection';
import { FeaturesShowcase } from '../components/landing/FeaturesShowcase';
import { HeroSection } from '../components/landing/HeroSection';
import { PublicLayout } from '../layouts/PublicLayout';

export function LandingPage() {
  return (
    <PublicLayout>
      <HeroSection />
      <FeaturesShowcase />
      <AboutSection />
    </PublicLayout>
  );
}
