// ECharts chỉ gồm phần dùng tới. Nạp bằng import() từ Chart.jsx sau khi cảnh 3D đã hiện.
import * as echarts from 'echarts/core';
import { BarChart, PieChart, LineChart, CustomChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, MarkLineComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([BarChart, PieChart, LineChart, CustomChart, GridComponent, TooltipComponent, MarkLineComponent, CanvasRenderer]);
export const { init } = echarts;
