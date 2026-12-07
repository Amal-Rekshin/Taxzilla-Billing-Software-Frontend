import SchedulerConsole from '../scheduler/SchedulerConsole';

/**
 * Developer panel: System Management -> Background Jobs. Replaces the former flat job list with the scheduler console
 * (registry, approvals, execution plans, configuration and emergency controls). "Run now" for safe automatic jobs is
 * available in each job's drawer.
 */
export default function DeveloperJobsView() {
  return <SchedulerConsole variant="developer" />;
}
