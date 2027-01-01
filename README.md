<p><img src="assets/logo.png" alt="IMD Rainfall Puller" width="200"></p>

# IMD Rainfall Puller (Google Earth Engine app)

Get IMD daily gridded rainfall (0.25 degree) for a point, a drawn area or your own boundary in India.

![Thumbnail](assets/thumbnail.png)

## What it does
- Daily, monthly total or annual total rainfall (daily is limited to 10 years at a time)
- Chart and CSV download
- Total rainfall map as GeoTIFF
- Rainfall only; this dataset has no temperature

## Run it
1. Open the [Earth Engine Code Editor](https://code.earthengine.google.com).
2. Paste `imd-rainfall-puller-gee.js`, save it and press **Run**.

## Publish it as an app
1. Click **Apps**, then **New App**, and choose this script.
2. Add the thumbnail and description in the Gallery tab, and the logo in the Logo tab.
3. Press **Publish**.

For your own boundary, upload the shapefile as a GEE asset, let anyone read it, and paste the asset ID in the app.

## Dates
The app uses IMD dates: rainfall on date D is the 24 hours ending 08:30 IST on D.

## Data and credit
Data: India Meteorological Department, through the Earth Engine dataset `IMD/RAINFALL`, for non-commercial use.
Cite: Pai et al. (2014), Mausam, 65(1), 1-18.

App by Harshit Prakash Madival, NITK Surathkal.
The MIT licence covers the code, not the IMD data.
