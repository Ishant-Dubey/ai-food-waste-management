import { AuthHeader } from './AuthHeader';
import { AuthPreviewPanel } from './AuthPreviewPanel';

export function AuthLayout({ mode, destination, selectedFacilityType, workspaceMode, children }) {
  return (
    <div className="relative flex min-h-screen w-full flex-col bg-[#080A07] text-[#F4F6EF]">
      <AuthHeader mode={mode} />

      <div className="mx-auto flex w-full max-w-[1200px] flex-1 items-center px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,0.45fr)_minmax(0,0.55fr)] lg:gap-12 xl:gap-16">
          {/* Left Column (~45%): Calm, high-contrast form stage without distracting animation behind inputs */}
          <div className="mx-auto w-full max-w-[448px] lg:mx-0 lg:max-w-[460px]">{children}</div>

          {/* Right Column (~55%): Bioluminescent Verdant workspace preview stage */}
          <div className="mx-auto w-full max-w-[540px] lg:max-w-none">
            <AuthPreviewPanel
              destination={destination}
              selectedFacilityType={selectedFacilityType}
              workspaceMode={workspaceMode}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
