import { AllocationChart, IncomeChart } from "./IncomeChart";

export default function OverviewCharts({ summary }) {
  return (
    <div className="charts">
      <IncomeChart summary={summary} />
      <AllocationChart summary={summary} />
    </div>
  );
}
