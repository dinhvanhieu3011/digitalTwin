import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, PieChart, LineChart, CustomChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, MarkLineComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([BarChart, PieChart, LineChart, CustomChart, GridComponent, TooltipComponent, MarkLineComponent, CanvasRenderer]);

/** Biểu đồ ECharts (canvas). `init` một lần, `setOption(option, true)` khi option đổi, resize theo khung, dispose khi gỡ. */
export default function Chart({ option, style, className = '' }) {
  const ref = useRef(null);
  const chart = useRef(null);
  const opt = useRef(option);
  opt.current = option;

  useEffect(() => {
    const el = ref.current;
    const c = echarts.init(el, null, { renderer: 'canvas' });
    chart.current = c;
    if (opt.current) c.setOption(opt.current, true);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => c.resize()) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      c.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    if (chart.current && option) chart.current.setOption(option, true);
  }, [option]);

  return <div ref={ref} className={`db-chart${className ? ` ${className}` : ''}`} style={style} />;
}
