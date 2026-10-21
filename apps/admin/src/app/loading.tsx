import { LoadingState } from '../components/feedback/loading-state';

export default function Loading() {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <LoadingState />
    </div>
  );
}
