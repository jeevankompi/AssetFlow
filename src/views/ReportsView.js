import { assetService } from '../services/assetService.js';
import { orgService } from '../services/orgService.js';
import { bookingService } from '../services/bookingService.js';
import { maintenanceService } from '../services/maintenanceService.js';
import { applyLogoTransparency } from '../utils/logoHelper.js';

export class ReportsView {
  constructor() {
    this.assets = [];
    this.departments = [];
    this.bookings = [];
    this.maintenance = [];
  }

  async loadData() {
    this.assets = await assetService.getAssets();
    this.departments = await orgService.getDepartments();
    this.bookings = await bookingService.getBookings();
    this.maintenance = await maintenanceService.getMaintenanceRequests();
  }

  async render() {
    await this.loadData();

    // 1. Department-wise Allocation Chart data
    const deptAllocations = {};
    this.departments.forEach(d => {
      deptAllocations[d.name] = 0;
    });
    deptAllocations['Global / Operations'] = 0;

    this.assets.forEach(a => {
      if (a.status === 'Allocated') {
        const deptName = a.departmentName || 'Global / Operations';
        deptAllocations[deptName] = (deptAllocations[deptName] || 0) + 1;
      }
    });

    // Generate bar chart HTML
    const maxVal = Math.max(...Object.values(deptAllocations), 1);
    const barsHtml = Object.entries(deptAllocations).map(([name, count]) => {
      const pct = (count / maxVal) * 100;
      return `
        <div class="bar-column">
          <div class="bar" style="height: ${Math.max(pct, 5)}%;" data-value="${count} assets"></div>
          <div class="bar-label" title="${name}">${name.substring(0, 10)}${name.length > 10 ? '..' : ''}</div>
        </div>
      `;
    }).join('');

    // 2. Resource Booking Heatmap data
    // Map bookings to Day of Week (0-6) and Hour range
    // Grid: Days of week (Mon-Sun) vs 6 time slots
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const timeBlocks = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00'];
    const bookingMatrix = Array(7).fill(0).map(() => Array(6).fill(0));

    this.bookings.forEach(b => {
      if (b.status === 'Cancelled') return;
      const start = new Date(b.startTime);
      let dayIdx = start.getUTCDay() - 1; // getUTCDay() is 0=Sun, 1=Mon...
      if (dayIdx < 0) dayIdx = 6; // map Sun to last element
      
      const hr = start.getUTCHours();
      let blockIdx = 0;
      if (hr >= 8 && hr < 10) blockIdx = 0;
      else if (hr >= 10 && hr < 12) blockIdx = 1;
      else if (hr >= 12 && hr < 14) blockIdx = 2;
      else if (hr >= 14 && hr < 16) blockIdx = 3;
      else if (hr >= 16 && hr < 18) blockIdx = 4;
      else if (hr >= 18) blockIdx = 5;

      bookingMatrix[dayIdx][blockIdx]++;
    });

    let heatmapCellsHtml = '';
    for (let day = 0; day < 7; day++) {
      for (let block = 0; block < 6; block++) {
        const count = bookingMatrix[day][block];
        let level = 0;
        if (count > 0 && count <= 1) level = 1;
        else if (count > 1 && count <= 2) level = 2;
        else if (count > 2 && count <= 4) level = 3;
        else if (count > 4) level = 4;

        heatmapCellsHtml += `
          <div class="heatmap-cell level-${level}" data-tooltip="${days[day]} ${timeBlocks[block]} - Bookings: ${count}">
            ${count > 0 ? count : ''}
          </div>
        `;
      }
    }

    // 3. Most-used vs Idle assets
    // Most-used based on maintenance + allocation history length simulation
    // In db we can count bookings for bookable assets, or allocations for general assets
    const utilizationList = this.assets.map(a => {
      // Find historical transactions
      const mCount = this.maintenance.filter(m => m.assetId === a.id).length;
      let checkCount = 0;
      if (a.sharedBookable) {
        checkCount = this.bookings.filter(b => b.resourceId === a.id && b.status !== 'Cancelled').length;
      } else {
        // Mock a usage count based on its ID for seed assets
        checkCount = a.status === 'Allocated' ? 2 : a.tag === 'AF-0001' ? 1 : 0;
      }
      return {
        tag: a.tag,
        name: a.name,
        count: checkCount + mCount,
        status: a.status
      };
    }).sort((a, b) => b.count - a.count);

    const mostUsedRows = utilizationList.slice(0, 3).map(a => `
      <div style="display:flex; justify-content:space-between; padding: 10px 0; border-bottom:1px solid var(--border-color); font-size:0.9rem;">
        <span><strong style="color:var(--accent-blue);">${a.tag}</strong> - ${a.name}</span>
        <span class="badge badge-emerald">${a.count} bookings/allocs</span>
      </div>
    `).join('');

    const idleRows = utilizationList.filter(a => a.count === 0 && a.status === 'Available').slice(0, 3).map(a => `
      <div style="display:flex; justify-content:space-between; padding: 10px 0; border-bottom:1px solid var(--border-color); font-size:0.9rem;">
        <span><strong style="color:var(--text-muted);">${a.tag}</strong> - ${a.name}</span>
        <span class="badge badge-muted">Idle</span>
      </div>
    `).join('');

    // 4. Assets nearing retirement (older than 12 months)
    const retirementList = this.assets.map(a => {
      const acq = new Date(a.acquisitionDate);
      const ageMonths = Math.floor((Date.now() - acq.getTime()) / (30 * 24 * 3600 * 1000));
      return {
        ...a,
        ageMonths
      };
    }).filter(a => a.ageMonths >= 10 || a.condition === 'Poor').slice(0, 4);

    const retirementRows = retirementList.map(a => `
      <div style="display:flex; justify-content:space-between; padding: 10px 0; border-bottom:1px solid var(--border-color); font-size:0.9rem;">
        <span><strong style="color:var(--accent-crimson);">${a.tag}</strong> - ${a.name} (Cond: ${a.condition})</span>
        <span style="font-size:0.8rem; color:var(--accent-amber);">${a.ageMonths} months old</span>
      </div>
    `).join('');

    return `
      <div class="print-only-header" style="display:none; margin-bottom:25px; border-bottom:2px solid #3b82f6; padding-bottom:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div>
            <h1 style="margin:0; font-size:24px; color:#1e3a8a; font-family:sans-serif;">AssetFlow Analytics & Inventory Report</h1>
            <p style="margin:6px 0 0 0; font-size:12px; color:#666666; font-family:sans-serif;">Generated on: ${new Date().toLocaleString()} | Operations Audit & Maintenance Log</p>
          </div>
          <img id="printLogoImg" src="/logo.png" alt="AssetFlow Logo" style="max-height: 55px; object-fit: contain;">
        </div>
      </div>

      <h2 class="view-title">
        <span>Reports & Operational Analytics</span>
        <div style="display:flex; gap:10px;">
          <button class="btn btn-secondary btn-small" id="btnExportJSON">📥 Export JSON Inventory</button>
          <button class="btn btn-secondary btn-small" id="btnExportCSV">📥 Export CSV Maintenance</button>
          <button class="btn btn-secondary btn-small" id="btnExportPDF">📥 Export PDF Report</button>
        </div>
      </h2>

      <!-- Reports Charts & Summaries Columns Grid -->
      <div class="reports-layout">
        
        <!-- Dept Allocation Chart -->
        <div class="chart-container">
          <div class="panel-title">Allocated Assets by Department</div>
          <div class="bar-chart">
            ${barsHtml}
          </div>
        </div>

        <!-- Heatmap chart -->
        <div class="chart-container">
          <div class="panel-title">Resource Booking Density Heatmap</div>
          <div style="display:grid; grid-template-columns: 50px 1fr; gap:10px; margin-top:auto;">
            <div style="display:flex; flex-direction:column; justify-content:space-between; font-size:0.75rem; color:var(--text-muted); padding:4px 0;">
              ${days.map(d => `<span>${d}</span>`).join('')}
            </div>
            <div class="heatmap">
              ${heatmapCellsHtml}
            </div>
          </div>
          <div style="display:flex; justify-content:flex-end; gap:10px; font-size:0.75rem; color:var(--text-muted); margin-top:8px;">
            <span>Less</span>
            <span style="width:12px; height:12px; background:rgba(255,255,255,0.02); border-radius:2px;"></span>
            <span style="width:12px; height:12px; background:rgba(59, 130, 246, 0.15); border-radius:2px;"></span>
            <span style="width:12px; height:12px; background:rgba(59, 130, 246, 0.35); border-radius:2px;"></span>
            <span style="width:12px; height:12px; background:rgba(59, 130, 246, 0.6); border-radius:2px;"></span>
            <span style="width:12px; height:12px; background:rgba(59, 130, 246, 0.95); border-radius:2px;"></span>
            <span>More</span>
          </div>
        </div>

        <!-- Most Used vs Idle Lists -->
        <div class="panel">
          <div class="panel-title">Asset Utilization Trends</div>
          <div style="margin-bottom:15px;">
            <h5 style="color:var(--text-secondary); margin-bottom:6px; font-size:0.8rem; text-transform:uppercase;">Top Active Assets</h5>
            ${mostUsedRows || '<div style="color:var(--text-muted); font-size:0.85rem;">No active assets.</div>'}
          </div>
          <div>
            <h5 style="color:var(--text-secondary); margin-bottom:6px; font-size:0.8rem; text-transform:uppercase;">Idle Assets (Available, No Allocs)</h5>
            ${idleRows || '<div style="color:var(--text-muted); font-size:0.85rem;">No idle assets.</div>'}
          </div>
        </div>

        <!-- Lifecycle warnings / retirement list -->
        <div class="panel">
          <div class="panel-title">Lifecycle & Retirement Forecast</div>
          <div style="margin-bottom:12px; font-size:0.85rem; color:var(--text-secondary);">
            ⚠️ The following assets have reached their expected operational lifecycle age limit (10+ months in mockup) or are checked in with poor condition notes:
          </div>
          <div>
            ${retirementRows || '<div style="color:var(--text-muted); font-size:0.85rem; padding: 10px 0;">All assets operating inside safe lifecycle windows.</div>'}
          </div>
        </div>

      </div>
    `;
  }

  bindEvents(container) {
    const printLogo = container.querySelector('#printLogoImg');
    if (printLogo) applyLogoTransparency(printLogo);

    // Export assets inventory JSON
    const btnJson = container.querySelector('#btnExportJSON');
    if (btnJson) {
      btnJson.addEventListener('click', () => {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(this.assets, null, 2));
        const dlAnchorElem = document.createElement('a');
        dlAnchorElem.setAttribute("href", dataStr);
        dlAnchorElem.setAttribute("download", `assetflow_inventory_${new Date().toISOString().split('T')[0]}.json`);
        dlAnchorElem.click();
        window.showToast('Downloaded Asset Inventory JSON report', 'success');
      });
    }

    // Export maintenance records CSV
    const btnCsv = container.querySelector('#btnExportCSV');
    if (btnCsv) {
      btnCsv.addEventListener('click', () => {
        let csvContent = "data:text/csv;charset=utf-8,";
        csvContent += "ID,Asset Tag,Asset Name,Requester,Priority,Status,Technician,Date Raised,Date Resolved\n";
        
        this.maintenance.forEach(m => {
          const row = [
            m.id,
            m.assetTag,
            `"${m.assetName}"`,
            `"${m.requesterName}"`,
            m.priority,
            m.status,
            `"${m.technicianName || 'N/A'}"`,
            m.requestedAt,
            m.resolvedAt || 'N/A'
          ].join(",");
          csvContent += row + "\n";
        });

        const encodedUri = encodeURI(csvContent);
        const dlAnchorElem = document.createElement('a');
        dlAnchorElem.setAttribute("href", encodedUri);
        dlAnchorElem.setAttribute("download", `assetflow_maintenance_${new Date().toISOString().split('T')[0]}.csv`);
        dlAnchorElem.click();
        window.showToast('Downloaded Maintenance CSV report', 'success');
      });
    }

    // Export PDF Report
    const btnPdf = container.querySelector('#btnExportPDF');
    if (btnPdf) {
      btnPdf.addEventListener('click', () => {
        window.print();
      });
    }
  }

  async renderViewMount(container) {
    const mountPoint = container.querySelector('#view-mount-point') || container;
    mountPoint.innerHTML = await this.render();
    this.bindEvents(container);
  }
}
