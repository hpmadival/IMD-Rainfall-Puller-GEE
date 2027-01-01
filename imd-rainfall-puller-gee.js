// IMD Rainfall Puller (Earth Engine app)
// Data: IMD daily gridded rainfall, 0.25 degree (IMD/RAINFALL). Non-commercial use only.
// IMD date D = 24 h ending 08:30 IST on D = asset starting 03:00 UTC on D-1.

var coll = ee.ImageCollection('IMD/RAINFALL').select('rainfall');
var NAVY = '#123a5e';
var GRID = [0.25, 0, 66.375, 0, -0.25, 38.625]; // IMD 0.25 degree grid
var VIS = {min: 0, max: 50, palette: ['ffffcc', 'a1dab4', '41b6c4', '2c7fb8', '253494']};
var firstDate = '1901-01-01', lastDate = null;
var drawn = null, clicked = null;

// ---------- widgets ----------
function label(text, style) { return ui.Label(text, style || {fontWeight: 'bold', color: NAVY}); }
var wide = {stretch: 'horizontal'};
var startBox = ui.Textbox({value: '2024-07-01', placeholder: 'YYYY-MM-DD'});
var endBox = ui.Textbox({value: '2024-07-31', placeholder: 'YYYY-MM-DD'});
var step = ui.Select({items: ['Daily', 'Monthly total', 'Annual total'], value: 'Daily', style: wide});
var latBox = ui.Textbox({value: '14.28', style: {width: '90px'}});
var lonBox = ui.Textbox({value: '74.44', style: {width: '90px'}});
var assetBox = ui.Textbox({placeholder: 'projects/your-project/assets/name', style: wide});
var pointPanel = ui.Panel([
  label('Type a location or click the map', {color: '#555'}),
  ui.Panel([ui.Label('Lat'), latBox, ui.Label('Lon'), lonBox], ui.Panel.Layout.flow('horizontal'))
]);
var drawPanel = ui.Panel([label('Draw on the map, then press Get rainfall', {color: '#555'})]);
var assetPanel = ui.Panel([label('Shapefile uploaded as a GEE asset (shared: anyone can read)', {color: '#555'}), assetBox]);
var status = ui.Label('Checking the latest available date...', {color: '#b00020'});
var results = ui.Panel();

var tools = Map.drawingTools();
tools.setShown(false);
var mode = ui.Select({
  items: ['Point', 'Draw an area', 'Shapefile asset'], value: 'Point', style: wide,
  onChange: function(m) {
    pointPanel.style().set('shown', m === 'Point');
    drawPanel.style().set('shown', m === 'Draw an area');
    assetPanel.style().set('shown', m === 'Shapefile asset');
    tools.layers().reset();
    tools.setShown(m === 'Draw an area');
    if (m === 'Draw an area') { tools.setShape('polygon'); tools.draw(); } else { tools.stop(); }
  }
});
drawPanel.style().set('shown', false);
assetPanel.style().set('shown', false);

Map.onClick(function(c) {
  if (mode.getValue() !== 'Point') return;
  latBox.setValue(c.lat.toFixed(4));
  lonBox.setValue(c.lon.toFixed(4));
});

// ---------- helpers ----------
function addDay(text, n) {
  var d = new Date(text + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function validDate(t) {
  var d = new Date(t + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(t) && !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}
// images for IMD dates from "from" up to, not including, "to"
function rain(from, to) {
  return coll.filterDate(ee.Date(from).advance(-1, 'day').advance(3, 'hour'),
                         ee.Date(to).advance(-1, 'day').advance(3, 'hour'));
}
function areaValue(img, region) {
  return img.reduceRegion({reducer: ee.Reducer.mean(), geometry: region,
    scale: 2500, maxPixels: 1e9, tileScale: 4}).get('rainfall');
}

function buildTable(start, endExcl, region, by) {
  if (by === 'Daily') {
    return ee.FeatureCollection(rain(start, endExcl).map(function(img) {
      return ee.Feature(null, {
        'Date': img.date().advance(1, 'day').format('YYYY-MM-dd'),
        'Rainfall (mm)': areaValue(img, region)});
    }));
  }
  var unit = by === 'Monthly total' ? 'month' : 'year';
  var s = ee.Date(start), e = ee.Date(endExcl);
  var first = ee.Date.parse('YYYY-MM-dd',
    unit === 'month' ? start.slice(0, 7) + '-01' : start.slice(0, 4) + '-01-01');
  var a = new Date(start), b = new Date(addDay(endExcl, -1));
  var n = b.getUTCFullYear() - a.getUTCFullYear();
  if (unit === 'month') n = n * 12 + b.getUTCMonth() - a.getUTCMonth();
  return ee.FeatureCollection(ee.List.sequence(0, n).map(function(i) {
    var p = first.advance(i, unit);
    var from = ee.Date(p.millis().max(s.millis()));
    var to = ee.Date(p.advance(1, unit).millis().min(e.millis()));
    var part = rain(from, to);
    return ee.Feature(null, {
      'Date': p.format(unit === 'month' ? 'YYYY-MM' : 'YYYY'),
      'Rainfall (mm)': areaValue(part.sum(), region),
      'Days used': part.size()});
  }));
}

function run() {
  results.clear();
  Map.layers().reset();
  var start = startBox.getValue(), end = endBox.getValue(), by = step.getValue();
  function stop(msg) { status.setValue(msg); }
  if (!lastDate) return stop('Still checking the dates. Try again in a moment.');
  if (!validDate(start) || !validDate(end) || start > end || start < firstDate || end > lastDate) {
    return stop('Use YYYY-MM-DD dates from ' + firstDate + ' to ' + lastDate + ', start first.');
  }
  if (by === 'Daily' && (new Date(end) - new Date(start)) / 864e5 > 3660) {
    return stop('Daily output is limited to 10 years. Choose monthly or annual totals.');
  }
  if (mode.getValue() === 'Point') {
    var lat = Number(latBox.getValue()), lon = Number(lonBox.getValue());
    if (!(lat >= 6 && lat <= 39 && lon >= 66 && lon <= 101)) return stop('Enter a location inside India.');
    show(ee.Geometry.Point([lon, lat]), start, end, by);
  } else if (mode.getValue() === 'Draw an area') {
    if (tools.layers().length() === 0 || tools.layers().get(0).geometries().length() === 0) {
      return stop('Draw a polygon or rectangle on the map first.');
    }
    tools.stop();
    show(tools.toFeatureCollection().geometry(), start, end, by);
  } else {
    var fc = ee.FeatureCollection(assetBox.getValue() || '');
    status.setValue('Reading the asset...');
    fc.size().evaluate(function(count, error) {
      if (error || !count) return stop('Could not read that asset. Check the ID and sharing.');
      show(fc.geometry(), start, end, by);
    });
  }
}

function show(region, start, end, by) {
  var endExcl = addDay(end, 1);
  var total = rain(start, endExcl).sum();
  var isPoint = mode.getValue() === 'Point';
  var mapImage = isPoint ? total : total.clip(region);
  var days = (new Date(endExcl) - new Date(start)) / 864e5;
  Map.addLayer(mapImage, {min: 0, max: days === 1 ? 50 : Math.min(4000, days * 25), palette: VIS.palette},
    'Total rainfall (mm)', true, 0.75);
  Map.addLayer(region, {color: 'd7301f'}, 'Selected location', true, 0.6);
  Map.centerObject(region, isPoint ? 8 : undefined);

  var table = buildTable(start, endExcl, region, by);
  results.add(ui.Chart.feature.byFeature(table, 'Date', ['Rainfall (mm)'])
    .setChartType('ColumnChart')
    .setOptions({title: by + ' rainfall (mm)', legend: {position: 'none'},
                 vAxis: {title: 'mm'}, colors: [NAVY]}));

  var links = ui.Panel();
  results.add(links);
  function addLink(text) {
    return function(url, error) {
      links.add(error ? ui.Label(text + ' failed. Try a shorter period or smaller area.')
                      : ui.Label(text, {color: '#1a5fb4'}, url));
    };
  }
  var columns = by === 'Daily' ? ['Date', 'Rainfall (mm)'] : ['Date', 'Rainfall (mm)', 'Days used'];
  var name = 'IMD rainfall ' + start + ' to ' + end;
  table.getDownloadURL('CSV', columns, name, addLink('Download table (CSV)'));
  var box = isPoint ? region.buffer(30000).bounds() : region.bounds();
  total.rename('rainfall').toFloat().getDownloadURL({
    name: 'IMD total rainfall', region: box, crs: 'EPSG:4326', crs_transform: GRID,
    format: 'GEO_TIFF'}, addLink('Download total rainfall map (GeoTIFF)'));
  status.setValue('Done. The map shows the total for the whole period.');
}

// ---------- layout ----------
var side = ui.Panel({style: {width: '370px', padding: '12px'}, widgets: [
  ui.Label('IMD Rainfall Puller', {fontSize: '24px', fontWeight: 'bold', color: NAVY}),
  ui.Label('Daily gridded rainfall for India, 0.25 degree'),
  label('1. Where'), mode, pointPanel, drawPanel, assetPanel,
  label('2. Start date'), startBox, label('End date'), endBox,
  label('3. Time step'), step,
  ui.Button({label: 'Get rainfall', onClick: run, style: wide}),
  status, results,
  ui.Label('Data: India Meteorological Department (Pai et al., 2014). Non-commercial use.',
    {fontSize: '11px', color: '#666'}),
  ui.Label('Built by Harshit Prakash Madival, NITK Surathkal', {fontSize: '11px', color: '#666'})
]});
ui.root.insert(0, side);
Map.setCenter(79, 22, 5);
Map.style().set('cursor', 'crosshair');

ee.Date(coll.aggregate_max('system:time_start')).advance(1, 'day').format('YYYY-MM-dd')
  .evaluate(function(d, error) {
    if (error) return status.setValue('Could not reach the dataset. Reload the page.');
    lastDate = d;
    status.setValue('Data available from ' + firstDate + ' to ' + d + '.');
  });
