import assert from 'node:assert/strict';
import * as THREE from '../three.module.js';
import {
  createLocalProjection, haversineMeters, isValidLatLon, getGeometryBounds, distanceToBoundsMeters
} from '../city-coordinate.js';
import {
  osmElementsToFeatureCollection, resolveNamedSites, getFeatureName
} from '../osm-to-geojson.js';
import {
  estimateBuildingHeight, estimateRoadWidth, classifyCityFeature, classifyLandmark, createCityWorld, disposeCityWorld
} from '../city-world.js';
import { selectNearbyDistricts, createDistrictStreamer } from '../district-streamer.js';
import { getOverpassQuery, keepFeatureInZone } from '../scripts/gis/build-lucknow-city.mjs';
import fs from 'node:fs';

assert.equal(isValidLatLon(26.8467, 80.9462), true);
assert.equal(isValidLatLon(100, 80), false);
const projection = createLocalProjection({ lat: 26.8467, lon: 80.9462 });
const origin = projection.project(26.8467, 80.9462);
assert.ok(Math.abs(origin.x) < 1e-9 && Math.abs(origin.z) < 1e-9);
const east = projection.project(26.8467, 80.9562);
assert.ok(east.x > 900 && east.x < 1100);
const north = projection.project(26.8567, 80.9462);
assert.ok(north.z < -900 && north.z > -1200);
const roundTrip = projection.unproject(east.x, east.z);
assert.ok(Math.abs(roundTrip.lat - 26.8467) < 1e-8);
assert.ok(Math.abs(roundTrip.lon - 80.9562) < 1e-8);
assert.ok(haversineMeters({lat:26.8467,lon:80.9462},{lat:26.8467,lon:80.9562}) > 900);
assert.deepEqual(getGeometryBounds({
  type:'Polygon',
  coordinates:[[[80.94,26.84],[80.95,26.84],[80.95,26.85],[80.94,26.84]]]
}),[80.94,26.84,80.95,26.85]);
assert.ok(distanceToBoundsMeters({lat:26.845,lon:80.945},[80.94,26.84,80.95,26.85])===0);

const osmFixture = [
  {type:'node',id:1,lat:26.8467,lon:80.9467,tags:{name:'Wave Mall',shop:'mall'}},
  {type:'way',id:10,tags:{building:'commercial',height:'21'},geometry:[
    {lat:26.8466,lon:80.9466},{lat:26.8466,lon:80.9468},
    {lat:26.8468,lon:80.9468},{lat:26.8468,lon:80.9466},{lat:26.8466,lon:80.9466}
  ]},
  {type:'way',id:12,tags:{shop:'mall',name:'Fixture Mall'},geometry:[
    {lat:26.8470,lon:80.9470},{lat:26.8470,lon:80.9472},
    {lat:26.8472,lon:80.9472},{lat:26.8472,lon:80.9470},{lat:26.8470,lon:80.9470}
  ]},
  {type:'way',id:11,tags:{highway:'residential',name:'Fixture Road'},geometry:[
    {lat:26.8465,lon:80.9464},{lat:26.8469,lon:80.9469}
  ]},
  {type:'relation',id:20,tags:{type:'multipolygon',building:'yes',name:'Fixture Arcade'},members:[
    {type:'way',ref:21,role:'outer',geometry:[
      {lat:26.8470,lon:80.9470},{lat:26.8470,lon:80.9473},
      {lat:26.8473,lon:80.9473},{lat:26.8473,lon:80.9470},{lat:26.8470,lon:80.9470}
    ]}
  ]}
];
const converted = osmElementsToFeatureCollection(osmFixture);
assert.equal(converted.type,'FeatureCollection');
assert.equal(converted.features.length,5);
assert.equal(converted.features.find(f=>f.id==='osm/way/10').geometry.type,'Polygon');
assert.equal(converted.features.find(f=>f.id==='osm/way/11').geometry.type,'LineString');
assert.equal(converted.features.find(f=>f.id==='osm/way/12').geometry.type,'Polygon');
assert.equal(converted.features.find(f=>f.id==='osm/relation/20').geometry.type,'Polygon');
assert.equal(getFeatureName(converted.features.find(feature=>feature.id==='osm/node/1')),'Wave Mall');
const siteMatches = resolveNamedSites(converted.features,[
  {id:'wave',name:'Wave Mall',aliases:['Wave Mall Lucknow']},
  {id:'missing',name:'Missing Monument'}
]);
assert.equal(siteMatches[0].status,'matched');
assert.equal(siteMatches[1].status,'unmatched');

assert.deepEqual(estimateBuildingHeight({height:'18'}),{height:18,source:'osm-height'});
assert.deepEqual(estimateBuildingHeight({'building:levels':'4'}),{height:12.8,source:'osm-building-levels'});
assert.equal(estimateBuildingHeight({building:'house'}).source,'estimated-default');
assert.deepEqual(estimateRoadWidth({width:'7.5'}),{width:7.5,source:'osm-width'});
assert.equal(estimateRoadWidth({highway:'residential'}).source,'estimated-road-class');
assert.equal(classifyCityFeature(converted.features.find(f=>f.id==='osm/way/10')),'building');
assert.equal(classifyCityFeature(converted.features.find(f=>f.id==='osm/way/11')),'road');
assert.equal(classifyLandmark({properties:{tags:{historic:'city_gate',name:'Rumi Gate'}}}),'city-gate');
assert.equal(classifyLandmark({properties:{tags:{building:'train_station',name:'Lucknow Charbagh Station'}}}),'station');
assert.equal(classifyLandmark({properties:{tags:{shop:'mall',name:'Fixture Mall'}}}),'mall');
assert.equal(classifyLandmark({properties:{tags:{name:'Chota Imambara'}}}),'heritage');

const geoFixture = {
  type:'FeatureCollection',
  features:[
    {type:'Feature',id:'building-1',geometry:{type:'Polygon',coordinates:[[
      [80.94660,26.84660],[80.94680,26.84660],[80.94680,26.84680],
      [80.94660,26.84680],[80.94660,26.84660]
    ]]},properties:{tags:{building:'commercial',height:'12'}}},
    {type:'Feature',id:'road-1',geometry:{type:'LineString',coordinates:[
      [80.9464,26.8465],[80.9469,26.8469]
    ]},properties:{tags:{highway:'residential'}}},
    {type:'Feature',id:'park-1',geometry:{type:'Polygon',coordinates:[[
      [80.9459,26.8465],[80.9461,26.8465],[80.9461,26.8467],
      [80.9459,26.8467],[80.9459,26.8465]
    ]]},properties:{tags:{leisure:'park'}}},
    {type:'Feature',id:'rumi-feature',geometry:{type:'Polygon',coordinates:[[
      [80.94620,26.84655],[80.94632,26.84655],[80.94632,26.84662],
      [80.94620,26.84662],[80.94620,26.84655]
    ]]},properties:{tags:{building:'yes',historic:'city_gate',name:'Rumi Gate'}}},
    {type:'Feature',id:'aminabad-feature',geometry:{type:'Point',coordinates:[80.94635,26.84672]},properties:{tags:{name:'Aminabad Market',amenity:'marketplace'}}}
  ]
};
const cityGroup = createCityWorld(THREE,geoFixture,{
  origin:{lat:26.8467,lon:80.9462},
  landmarkSites:{
    'rumi-feature':{id:'rumi-darwaza',name:'Rumi Darwaza'},
    'aminabad-feature':{id:'aminabad',name:'Aminabad'}
  }
});
assert.equal(cityGroup.userData.cityStats.buildings,2);
assert.equal(cityGroup.userData.cityStats.roads,1);
assert.equal(cityGroup.userData.cityStats.greenSpaces,1);
assert.equal(cityGroup.userData.cityStats.landmarks,2);
assert.equal(cityGroup.userData.cityStats.landmarkTypes['city-gate'],1);
assert.equal(cityGroup.userData.cityStats.landmarkTypes.market,1);
assert.equal(cityGroup.children.length,5);
disposeCityWorld(cityGroup);
assert.equal(cityGroup.children.length,0);

const zoneA = {id:'zone-a',bounds:[80.94,26.84,80.95,26.85],geojson:'zone-a.geojson'};
const zoneB = {id:'zone-b',bounds:[80.97,26.87,80.98,26.88],geojson:'zone-b.geojson'};
assert.deepEqual(selectNearbyDistricts({lat:26.845,lon:80.945},[zoneA,zoneB],{loadRadiusMeters:2000}).map(z=>z.id),['zone-a']);
const mockScene = {children:[],add(group){this.children.push(group);},remove(group){this.children=this.children.filter(item=>item!==group);}};
const streamer = createDistrictStreamer({
  THREE, scene:mockScene, baseUrl:'https://example.test/city/',
  fetcher:async url=>({
    ok:true,
    json:async()=>geoFixture
  }),
  loadRadiusMeters:2000
});
const firstUpdate = await streamer.update({lat:26.845,lon:80.945},[zoneA,zoneB]);
assert.deepEqual(firstUpdate.loaded,['zone-a']);
assert.equal(mockScene.children.length,1);
const statsBeforeDispose = streamer.getStats();
assert.equal(statsBeforeDispose.loadedDistricts.length,1);
await streamer.update({lat:26.875,lon:80.975},[zoneA,zoneB]);
assert.deepEqual(streamer.getStats().loadedDistricts,['zone-b']);
assert.equal(mockScene.children.length,1);
streamer.dispose();
assert.equal(mockScene.children.length,0);
assert.equal(streamer.getStats().loadedDistricts.length,0);

const squareZone = {type:'Polygon',coordinates:[[
  [80.94,26.84],[80.96,26.84],[80.96,26.86],[80.94,26.86],[80.94,26.84]
]]};
assert.equal(keepFeatureInZone(geoFixture.features[0],squareZone),true);
assert.ok(getOverpassQuery([80.94,26.84,80.96,26.86]).includes('way["building"]'));
assert.ok(getOverpassQuery([80.94,26.84,80.96,26.86]).includes('way["highway"]'));

const missionSites = JSON.parse(fs.readFileSync(new URL('../city-data/mission-sites.json',import.meta.url),'utf8'));
const gisManifest = JSON.parse(fs.readFileSync(new URL('../city-data/manifest.json',import.meta.url),'utf8'));
assert.equal(gisManifest.status,'source-configured-not-yet-extracted');
assert.equal(missionSites.groups.length,4);
assert.ok(missionSites.groups.some(group=>group.sites.some(site=>site.id==='lulu-mall')));
assert.ok(missionSites.groups.some(group=>group.sites.some(site=>site.id==='wave-mall')));
console.log('Lucknow GIS QA PASS: coordinate projection, OSM polygon/road conversion, site matching, Three.js geometry and zone streaming.');
