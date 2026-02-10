
sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "../util/DataAggregator"
], function (Controller, JSONModel, Filter, FilterOperator, MessageToast, MessageBox, DataAggregator) {
    "use strict";
    return Controller.extend("com.sap.materialplanninginsights.controller.MaterialPlanningInsights", {
        onInit: function () {
            // Initialize view model
            var oViewModel = new JSONModel({
                busy: false,
                materials: [],
                plants: [],
                salesOrgs: [],
                selectedMaterial: "",
                selectedPlant: "",
                dateRange: "",
                reportVisible: false,
                reportData: [],
                materialTypes: [
                    { type: "FERT", description: "Finished Goods" },
                    { type: "HALB", description: "Semi-Finished Goods" },
                    { type: "ROH", description: "Raw Materials" },
                    { type: "VERP", description: "Packaging Materials" }
                ]
            });
            this.getView().setModel(oViewModel, "viewModel");
            // Initialize data aggregator
            this.oDataAggregator = new DataAggregator();
            // Wait for component to be fully initialized before loading data
            var oComponent = this.getOwnerComponent();
            if (oComponent && oComponent.getModel()) {
                oComponent.getModel().attachMetadataLoaded(function () {
                    this._loadInitialData();
                }.bind(this));
            }
        },
        _loadInitialData: function () {
            this.getView().getModel("viewModel").setProperty("/busy", true);
            // Load initial data for dropdowns
            Promise.allSettled([
                this._loadMaterialMasterData(),
                this._loadPlantData(),
                this._loadSalesOrgData()
            ]).then(function (results) {
                var bHasData = false;
                results.forEach(function (result, index) {
                    if (result.status === "fulfilled") {
                        bHasData = true;
                    } else {
                        var sService = ["Material Master", "Plant", "Sales Org"][index];
                        console.warn(sService + " loading failed:", result.reason);
                    }
                });
                if (bHasData) {
                    MessageToast.show("Initial data loaded successfully");
                } else {
                    MessageBox.warning("Unable to load initial data. Please check your connection.");
                }
                this.getView().getModel("viewModel").setProperty("/busy", false);
            }.bind(this));
        },
        _loadMaterialMasterData: function () {
            return new Promise(function (resolve, reject) {
                var oModel = this.getOwnerComponent().getModel("YY1_PIRUPLOADPLAN_CDS");
                if (!oModel) {
                    console.warn("Material OData model not available.");
                    reject(new Error("Material OData model is not initialized"));
                    return;
                }
                oModel.metadataLoaded().then(function () {
                    oModel.read("/YY1_PIRUPLOADPLAN", {
                        success: function (oData) {
                            var aResults = oData.results || [];
                            var oViewModel = this.getView().getModel("viewModel");
                            // Extract unique materials
                            var aMaterials = [];
                            var oMaterialMap = {};
                            aResults.forEach(function (oItem) {
                                if (oItem.Material && !oMaterialMap[oItem.Material]) {
                                    oMaterialMap[oItem.Material] = true;
                                    aMaterials.push({
                                        Material: oItem.Material,
                                        MaterialDescription: oItem.MaterialDescription || "",
                                        MaterialType: oItem.MaterialType || ""
                                    });
                                }
                            });
                            oViewModel.setProperty("/materials", aMaterials);
                            resolve(aResults);
                        }.bind(this),
                        error: function (oError) {
                            console.error("Error reading material data:", oError);
                            reject(oError);
                        }
                    });
                }.bind(this)).catch(function (oError) {
                    console.error("Metadata loading failed:", oError);
                    reject(oError);
                });
            }.bind(this));
        },
        _loadPlantData: function () {
            return new Promise(function (resolve, reject) {
                var oModel = this.getOwnerComponent().getModel();
                if (!oModel) {
                    console.warn("Sales OData model not available.");
                    reject(new Error("Sales OData model is not initialized"));
                    return;
                }
                oModel.metadataLoaded().then(function () {
                    oModel.read("/YY1_SALESDATA_API", {
                        success: function (oData) {
                            var aResults = oData.results || [];
                            var oViewModel = this.getView().getModel("viewModel");
                            // Extract unique plants
                            var aPlants = [];
                            var oPlantMap = {};
                            aResults.forEach(function (oItem) {
                                if (oItem.Plant && !oPlantMap[oItem.Plant]) {
                                    oPlantMap[oItem.Plant] = true;
                                    aPlants.push({ Plant: oItem.Plant });
                                }
                            });
                            oViewModel.setProperty("/plants", aPlants);
                            resolve(aResults);
                        }.bind(this),
                        error: function (oError) {
                            console.error("Error reading plant data:", oError);
                            reject(oError);
                        }
                    });
                }.bind(this)).catch(function (oError) {
                    console.error("Metadata loading failed:", oError);
                    reject(oError);
                });
            }.bind(this));
        },
        _loadSalesOrgData: function () {
            return new Promise(function (resolve, reject) {
                var oModel = this.getOwnerComponent().getModel();
                if (!oModel) {
                    console.warn("Sales OData model not available.");
                    reject(new Error("Sales OData model is not initialized"));
                    return;
                }
                oModel.metadataLoaded().then(function () {
                    oModel.read("/YY1_SALESDATA_API", {
                        success: function (oData) {
                            var aResults = oData.results || [];
                            var oViewModel = this.getView().getModel("viewModel");
                            // Extract unique sales organizations
                            var aSalesOrgs = [];
                            var oSalesOrgMap = {};
                            aResults.forEach(function (oItem) {
                                if (oItem.SalesOrganization && !oSalesOrgMap[oItem.SalesOrganization]) {
                                    oSalesOrgMap[oItem.SalesOrganization] = true;
                                    aSalesOrgs.push({ salesOrg: oItem.SalesOrganization });
                                }
                            });
                            oViewModel.setProperty("/salesOrgs", aSalesOrgs);
                            resolve(aResults);
                        }.bind(this),
                        error: function (oError) {
                            console.error("Error reading sales org data:", oError);
                            reject(oError);
                        }
                    });
                }.bind(this)).catch(function (oError) {
                    console.error("Metadata loading failed:", oError);
                    reject(oError);
                });
            }.bind(this));
        },
        onExecute: function () {
            var that = this;
            var oViewModel = this.getView().getModel("viewModel");
            // Get filter values
            var oDateRangeFilter = this.byId("dateRangeFilter");
            var oMaterialFilter = this.byId("materialFilter");
            var oMaterialTypeFilter = this.byId("materialTypeFilter");
            // Validate date range
            if (!oDateRangeFilter || !oDateRangeFilter.getDateValue()) {
                MessageBox.warning("Please select a date range before executing.");
                return;
            }
            var oStartDate = oDateRangeFilter.getDateValue();
            var oEndDate = oDateRangeFilter.getSecondDateValue() || new Date();
            // Validate date range logic
            if (oStartDate > oEndDate) {
                MessageBox.error("Invalid date range. From Date must be before To Date.");
                return;
            }
            // Get selected materials from MultiInput tokens
            var aSelectedMaterials = [];
            if (oMaterialFilter) {
                var aTokens = oMaterialFilter.getTokens();
                aSelectedMaterials = aTokens.map(function (oToken) {
                    return oToken.getKey() || oToken.getText();
                });
            }

            // Get selected material types
            var aSelectedMaterialTypes = oMaterialTypeFilter ? oMaterialTypeFilter.getSelectedKeys() : [];
            // Get data type selections
            var bIncludePIR = this.byId("includePIR").getSelected();
            var bIncludeSales = this.byId("includeSales").getSelected();
            var bIncludeConsumption = this.byId("includeConsumption").getSelected();
            // Set busy indicator
            oViewModel.setProperty("/busy", true);
            // Build filters
            var aSalesFilters = this._buildSalesFilters(aSelectedMaterials, aSelectedMaterialTypes, oStartDate, oEndDate);
            var aPIRFilters = this._buildPIRFilters(aSelectedMaterials, aSelectedMaterialTypes, oStartDate, oEndDate);
            var aConsumptionFilters = this._buildConsumptionFilters(oStartDate, oEndDate);
            var aStockFilters = this._buildStockFilters();
            // Get list of unique materials from sales data for stock lookup
            var aMaterialsForStock = [];

            // Load all required data
            Promise.all([
                bIncludePIR ? this._loadPIRData(aPIRFilters) : Promise.resolve([]),
                bIncludeSales ? this._loadSalesDataForReport(aSalesFilters) : Promise.resolve([]),
                bIncludeConsumption ? this._loadConsumptionData(aConsumptionFilters) : Promise.resolve([])
            ]).then(function (results) {
                var oPIRData = results[0] || [];
                var oSalesData = results[1] || [];
                var oConsumptionData = results[2] || [];

                console.log("Data loaded - PIR:", oPIRData.length, "Sales:", oSalesData.length,
                    "Consumption:", oConsumptionData.length);

                // Create report data with monthly buckets
                var oMaterialMap = {};
                var oEndDate = new Date();
                console.log("Sample sales record:", oSalesData[0]);

                // Initialize structure for each material from sales data
                oSalesData.forEach(function (oSale) {
                    var sMaterial = oSale.Material;
                    if (!oMaterialMap[sMaterial]) {
                        oMaterialMap[sMaterial] = {
                            material: sMaterial,
                            materialDescription: oSale.MaterialDescription || oSale.ProductDescription || "",
                            // PIR monthly buckets (0 = current month, 5 = 5 months ago)
                            pirMonth0: 0, pirMonth1: 0, pirMonth2: 0, pirMonth3: 0, pirMonth4: 0, pirMonth5: 0,
                            avgPIR: 0,
                            // Sales monthly buckets
                            salesMonth0: 0, salesMonth1: 0, salesMonth2: 0, salesMonth3: 0, salesMonth4: 0, salesMonth5: 0,
                            avgSales: 0,
                            // Consumption monthly buckets
                            consMonth0: 0, consMonth1: 0, consMonth2: 0, consMonth3: 0, consMonth4: 0, consMonth5: 0,
                            avgConsumption: 0,
                            // Stock and shortage
                            availableStock: 0,
                            shortageQty: 0
                        };
                    }
                    // Get ProductType and GoodsMovement from the record
                    var sProductType = oSale.ProductType || oSale.MaterialType || "";
                    var sGoodsMovement = oSale.GoodsMovementType || oSale.MovementType || "";
                    var nQty = parseFloat(oSale.QuantityInBaseUnit || 0);
                    // Calculate month difference
                    var oSaleDate = new Date(oSale.PostingDate || oSale.CreationDate);
                    var nMonthDiff = (oEndDate.getFullYear() - oSaleDate.getFullYear()) * 12 +
                        (oEndDate.getMonth() - oSaleDate.getMonth());
                    if (nMonthDiff >= 0 && nMonthDiff < 6) {
                        // FERT + 601 → Sales columns
                        if (sProductType === "FERT" && sGoodsMovement === "601") {
                            var sSalesField = "salesMonth" + nMonthDiff;
                            oMaterialMap[sMaterial][sSalesField] += nQty;
                        }
                        // HALB, ROH, VERP + 261 → Consumption columns
                        else if ((sProductType === "HALB" || sProductType === "ROH" || sProductType === "VERP") &&
                            sGoodsMovement === "261") {
                            var sConsField = "consMonth" + nMonthDiff;
                            oMaterialMap[sMaterial][sConsField] += nQty;
                        }
                    }
                });

                // Bucket PIR data by month
                oPIRData.forEach(function (oPIR) {
                    var sMaterial = oPIR.MATERIAL || oPIR.Material;
                    if (oMaterialMap[sMaterial]) {
                        // Parse PIRDATE (YYYYMMDD format)
                        var sPirDate = oPIR.PIRDATE || "";
                        if (sPirDate.length === 8) {
                            var oPirDate = new Date(
                                parseInt(sPirDate.substr(0, 4)),
                                parseInt(sPirDate.substr(4, 2)) - 1,
                                parseInt(sPirDate.substr(6, 2))
                            );
                            var nMonthDiff = (oEndDate.getFullYear() - oPirDate.getFullYear()) * 12 +
                                (oEndDate.getMonth() - oPirDate.getMonth());
                            if (nMonthDiff >= 0 && nMonthDiff < 6) {
                                var sField = "pirMonth" + nMonthDiff;
                                oMaterialMap[sMaterial][sField] += parseFloat(oPIR.PIRQUANTITY || 0);
                            }
                        }
                    }
                });

                // Extract unique materials for stock data lookup
                var aMaterialsForStock = Object.keys(oMaterialMap);
                console.log("Loading stock data for", aMaterialsForStock.length, "materials");

                // Load stock data for all materials
                return that._loadStockDataForMaterials(aMaterialsForStock).then(function (oStockMap) {
                    console.log("Stock data loaded. Applying to materials...");

                    // Apply stock quantities to each material
                    Object.keys(oMaterialMap).forEach(function (sMaterial) {
                        var oMat = oMaterialMap[sMaterial];

                        // Set available stock from stock map
                        oMat.availableStock = oStockMap[sMaterial] || 0;

                        // Calculate average PIR
                        var totalPIR = oMat.pirMonth0 + oMat.pirMonth1 + oMat.pirMonth2 +
                            oMat.pirMonth3 + oMat.pirMonth4 + oMat.pirMonth5;
                        oMat.avgPIR = Math.round(totalPIR / 6);

                        // Calculate average Sales
                        var totalSales = oMat.salesMonth0 + oMat.salesMonth1 + oMat.salesMonth2 +
                            oMat.salesMonth3 + oMat.salesMonth4 + oMat.salesMonth5;
                        oMat.avgSales = Math.round(totalSales / 6);

                        // Calculate average Consumption
                        var totalCons = oMat.consMonth0 + oMat.consMonth1 + oMat.consMonth2 +
                            oMat.consMonth3 + oMat.consMonth4 + oMat.consMonth5;
                        oMat.avgConsumption = Math.round(totalCons / 6);

                        // Calculate shortage (PIR - Stock)
                        oMat.shortageQty = Math.max(0, oMat.avgPIR - oMat.availableStock);
                    });

                    return oMaterialMap;
                });
            }).then(function (oMaterialMap) {
                // Convert map to array
                var aReportData = Object.keys(oMaterialMap).map(function (sMaterial) {
                    return oMaterialMap[sMaterial];
                });
                console.log("Report data generated:", aReportData.length, "materials");
                console.log("First 3 report records:", aReportData.slice(0, 3));
                // Set report data
                oViewModel.setProperty("/reportData", aReportData);
                oViewModel.setProperty("/reportVisible", true);
                console.log("Report data set. Generating columns...");
                // Generate full report columns
                that._generateSimpleColumnsForSales();
                oViewModel.setProperty("/busy", false);
                MessageToast.show("Report generated with " + aReportData.length + " materials");
            }).catch(function (oError) {
                console.error("Error generating report:", oError);
                MessageBox.error("Failed to generate report: " + (oError.message || "Unknown error"));
                oViewModel.setProperty("/busy", false);
            });
        },
        _generateSimpleColumnsForSales: function () {
            var oTable = this.byId("reportTable");
            if (!oTable) {
                console.error("Report table not found");
                return;
            }
            console.log("Generating full report columns...");
            // Remove existing columns
            oTable.removeAllColumns();
            // Get month labels for headers
            var oEndDate = new Date();
            var aMonthLabels = this._generateMonthLabels(oEndDate);
            // ========== FIXED COLUMNS ==========
            // Material column
            oTable.addColumn(new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Material" }),
                template: new sap.m.Text({ text: "{viewModel>material}" }),
                width: "120px"
            }));
            // Material Description column
            oTable.addColumn(new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Material Description" }),
                template: new sap.m.Text({ text: "{viewModel>materialDescription}" }),
                width: "180px"
            }));
            // ========== PIR COLUMNS (YELLOW) ==========
            for (var i = 0; i < 6; i++) {
                oTable.addColumn(new sap.ui.table.Column({
                    label: new sap.m.Label({ text: aMonthLabels[i] + " PIR" }).addStyleClass("pirColumnHeader"),
                    template: new sap.m.Text({ text: "{viewModel>pirMonth" + i + "}" }).addStyleClass("pirCell"),
                    width: "75px",
                    hAlign: "End"
                }));
            }
            // Avg PIR
            oTable.addColumn(new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Avg PIR" }).addStyleClass("pirColumnHeader"),
                template: new sap.m.Text({ text: "{viewModel>avgPIR}" }).addStyleClass("avgPirCell"),
                width: "75px",
                hAlign: "End"
            }));
            // ========== SALES COLUMNS (GREEN) ==========
            for (var j = 0; j < 6; j++) {
                oTable.addColumn(new sap.ui.table.Column({
                    label: new sap.m.Label({ text: aMonthLabels[j] + " Sales" }).addStyleClass("salesColumnHeader"),
                    template: new sap.m.Text({ text: "{viewModel>salesMonth" + j + "}" }).addStyleClass("salesCell"),
                    width: "75px",
                    hAlign: "End"
                }));
            }
            // Avg Sales
            oTable.addColumn(new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Avg Sales" }).addStyleClass("salesColumnHeader"),
                template: new sap.m.Text({ text: "{viewModel>avgSales}" }).addStyleClass("avgSalesCell"),
                width: "75px",
                hAlign: "End"
            }));
            // ========== CONSUMPTION COLUMNS (ORANGE) ==========
            for (var k = 0; k < 6; k++) {
                oTable.addColumn(new sap.ui.table.Column({
                    label: new sap.m.Label({ text: aMonthLabels[k] + " Cons" }).addStyleClass("consumptionColumnHeader"),
                    template: new sap.m.Text({ text: "{viewModel>consMonth" + k + "}" }).addStyleClass("consumptionCell"),
                    width: "75px",
                    hAlign: "End"
                }));
            }
            // Avg Consumption
            oTable.addColumn(new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Avg Cons" }).addStyleClass("consumptionColumnHeader"),
                template: new sap.m.Text({ text: "{viewModel>avgConsumption}" }).addStyleClass("avgConsCell"),
                width: "75px",
                hAlign: "End"
            }));
            // ========== STOCK COLUMN (BLUE) ==========
            oTable.addColumn(new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Available Stock" }).addStyleClass("stockColumnHeader"),
                template: new sap.m.Text({ text: "{viewModel>availableStock}" }).addStyleClass("stockCell"),
                width: "90px",
                hAlign: "End"
            }));
            // ========== SHORTAGE COLUMN (RED) ==========
            oTable.addColumn(new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Shortage Qty" }).addStyleClass("shortageColumnHeader"),
                template: new sap.m.Text({ text: "{viewModel>shortageQty}" }).addStyleClass("shortageCell"),
                width: "90px",
                hAlign: "End"
            }));
            // Force table to rebind
            oTable.bindRows("viewModel>/reportData");
            console.log("Full report columns generated. Total columns:", oTable.getColumns().length);
        },
        _generateMonthLabels: function (oEndDate) {
            var aLabels = [];
            var oDate = new Date(oEndDate);
            for (var i = 0; i < 6; i++) {
                var sMonth = oDate.toLocaleString('en-US', { month: 'short' });
                aLabels.push(sMonth);
                oDate.setMonth(oDate.getMonth() - 1);
            }
            return aLabels;
        },
        _buildSalesFilters: function (aSelectedMaterials, aSelectedMaterialTypes, oStartDate, oEndDate) {
            var aFilters = [];
            // Material filters - use EQ for each selected material
            if (aSelectedMaterials && aSelectedMaterials.length > 0) {
                var aMaterialFilters = aSelectedMaterials.map(function (sMaterial) {
                    return new Filter("Material", FilterOperator.EQ, sMaterial);
                });
                aFilters.push(new Filter({
                    filters: aMaterialFilters,
                    and: false
                }));
            }
            // Material type filters
            if (aSelectedMaterialTypes && aSelectedMaterialTypes.length > 0) {
                var aMaterialTypeFilters = aSelectedMaterialTypes.map(function (sType) {
                    return new Filter("ProductType", FilterOperator.EQ, sType);
                });
                aFilters.push(new Filter({
                    filters: aMaterialTypeFilters,
                    and: false
                }));
            }
            // Date range filters
            if (oStartDate && oEndDate) {
                aFilters.push(new Filter("PostingDate", FilterOperator.BT, oStartDate, oEndDate));
            }
            return aFilters;
        },
        _buildPIRFilters: function (aSelectedMaterialTypes, oStartDate, oEndDate) {
            var aFilters = [];
            // Note: MaterialType field doesn't exist in YY1_PIRUPLOADPLAN metadata
            // Skipping MaterialType filter - will be handled in DataAggregator if needed
            // Date range filters using PIRDATE (string field in YYYYMMDD format)
            if (oStartDate && oEndDate) {
                var oExtendedStartDate = new Date(oStartDate);
                oExtendedStartDate.setMonth(oExtendedStartDate.getMonth() - 5);
                // Format dates as YYYYMMDD strings for PIRDATE field
                var sStartDate = this._formatDateForPIR(oExtendedStartDate);
                var sEndDate = this._formatDateForPIR(oEndDate);
                aFilters.push(new Filter("PIRDATE", FilterOperator.BT, sStartDate, sEndDate));
            }
            return aFilters;
        },
        /**
         * Format date as YYYYMMDD string for PIR service
         * @param {Date} oDate - Date object to format
         * @returns {string} Formatted date string
         */
        _formatDateForPIR: function (oDate) {
            var sYear = oDate.getFullYear().toString();
            var sMonth = (oDate.getMonth() + 1).toString().padStart(2, '0');
            var sDay = oDate.getDate().toString().padStart(2, '0');
            return sYear + sMonth + sDay;
        },
        _buildConsumptionFilters: function (oStartDate, oEndDate) {
            var aFilters = [];
            // Date range filters
            if (oStartDate && oEndDate) {
                aFilters.push(new Filter("PostingDate", FilterOperator.BT, oStartDate, oEndDate));
            }
            return aFilters;
        },
        _buildStockFilters: function () {
            var aFilters = [];
            // No filters needed - load all stock data
            return aFilters;
        },
        _loadPIRData: function (aFilters) {
            var that = this;
            return new Promise(function (resolve, reject) {
                var oModel = that.getOwnerComponent().getModel("YY1_PIRUPLOADPLAN_CDS");
                if (!oModel) {
                    console.warn("PIR model not available");
                    resolve([]);
                    return;
                }
                oModel.read("/YY1_PIRUPLOADPLAN", {
                    filters: aFilters || [],
                    success: function (oData) {
                        console.log("PIR data loaded:", oData.results ? oData.results.length : 0, "records");
                        resolve(oData.results || []);
                    },
                    error: function (oError) {
                        console.error("Error loading PIR data:", oError);
                        MessageToast.show("PIR data could not be loaded");
                        resolve([]);
                    }
                });
            });
        },
        _loadSalesDataForReport: function (aFilters) {
            var that = this;
            return new Promise(function (resolve, reject) {
                var oModel = that.getOwnerComponent().getModel();
                if (!oModel) {
                    console.warn("Sales model not available");
                    resolve([]);
                    return;
                }
                oModel.read("/YY1_SALESDATA_API", {
                    filters: aFilters || [],
                    success: function (oData) {
                        console.log("Sales data loaded:", oData.results ? oData.results.length : 0, "records");
                        resolve(oData.results || []);
                    },
                    error: function (oError) {
                        console.error("Error loading sales data:", oError);
                        MessageToast.show("Sales data could not be loaded");
                        resolve([]);
                    }
                });
            });
        },
        _loadConsumptionData: function (aFilters) {
            var that = this;
            return new Promise(function (resolve, reject) {
                var oModel = that.getOwnerComponent().getModel("consumptionModel");
                if (!oModel) {
                    console.warn("Consumption model not available. Using empty data.");
                    resolve([]);
                    return;
                }
                oModel.read("/  ", {
                    filters: aFilters || [],
                    success: function (oData) {
                        console.log("Consumption data loaded:", oData.results ? oData.results.length : 0, "records");
                        resolve(oData.results || []);
                    },
                    error: function (oError) {
                        console.error("Error loading consumption data:", oError);
                        MessageToast.show("Consumption data could not be loaded");
                        resolve([]);
                    }
                });
            });
        },
        _loadStockData: function (aFilters) {
            var that = this;
            return new Promise(function (resolve, reject) {
                var oModel = that.getOwnerComponent().getModel("stockModel");
                if (!oModel) {
                    console.warn("Stock model not available. Using empty data.");
                    resolve([]);
                    return;
                }
                oModel.read("/YY1_API_StockQuantityCurr", {
                    filters: aFilters || [],
                    success: function (oData) {
                        console.log("Stock data loaded:", oData.results ? oData.results.length : 0, "records");
                        resolve(oData.results || []);
                    },
                    error: function (oError) {
                        console.error("Error loading stock data:", oError);
                        MessageToast.show("Stock data could not be loaded");
                        resolve([]);
                    }
                });
            });
        },
        _generateDynamicColumns: function (aMonthKeys) {
            var oTable = this.byId("reportTable");
            if (!oTable) {
                return;
            }
            // Remove all existing dynamic columns (keep only Material, Description, and Type)
            var aColumns = oTable.getColumns();
            for (var i = aColumns.length - 1; i >= 3; i--) {
                oTable.removeColumn(aColumns[i]);
            }
            // Add PIR columns
            this._addColumnGroup(oTable, aMonthKeys, "PIR", "pir", "avgPIR");
            // Add Sales columns
            this._addColumnGroup(oTable, aMonthKeys, "Sales", "sales", "avgSales");
            // Add Consumption columns
            this._addColumnGroup(oTable, aMonthKeys, "Consumption", "consumption", "avgConsumption");
            // Add Analysis columns
            this._addAnalysisColumns(oTable);
        },
        _addColumnGroup: function (oTable, aMonthKeys, sGroupName, sDataProperty, sAvgProperty) {
            var sap = window.sap;
            // Add month columns
            aMonthKeys.forEach(function (oMonth) {
                var oColumn = new sap.ui.table.Column({
                    label: new sap.m.Label({ text: oMonth.displayName }),
                    template: new sap.m.Text({
                        text: {
                            path: "viewModel>" + sDataProperty + "/" + oMonth.bucketKey,
                            formatter: function (value) {
                                return value ? value.toFixed(2) : "0.00";
                            }
                        },
                        wrapping: false
                    }).addStyleClass("dataCell " + sDataProperty + "Cell"),
                    width: "8rem",
                    hAlign: "End"
                });
                oTable.addColumn(oColumn);
            });
            // Add average column
            var oAvgColumn = new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Avg " + sGroupName }),
                template: new sap.m.Text({
                    text: {
                        path: "viewModel>" + sAvgProperty,
                        formatter: function (value) {
                            return value ? value.toFixed(2) : "0.00";
                        }
                    },
                    wrapping: false
                }).addStyleClass("averageCell"),
                width: "8rem",
                hAlign: "End"
            });
            oTable.addColumn(oAvgColumn);
        },
        _addAnalysisColumns: function (oTable) {
            var sap = window.sap;
            // Available Stock column
            var oStockColumn = new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Available Stock" }),
                template: new sap.m.Text({
                    text: {
                        path: "viewModel>availableStock",
                        formatter: function (value) {
                            return value ? value.toFixed(2) : "0.00";
                        }
                    },
                    wrapping: false
                }),
                width: "10rem",
                hAlign: "End"
            });
            oTable.addColumn(oStockColumn);
            // Shortage qty column
            var oShortageColumn = new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Shortage Qty" }),
                template: new sap.m.Text({
                    text: {
                        path: "viewModel>shortageQty",
                        formatter: function (value) {
                            return value > 0 ? value.toFixed(2) : "0.00";
                        }
                    },
                    wrapping: false
                }).addStyleClass("shortageCell"),
                width: "9rem",
                hAlign: "End"
            });
            oTable.addColumn(oShortageColumn);
            // PIR vs Sales Variance column
            var oVarianceColumn = new sap.ui.table.Column({
                label: new sap.m.Label({ text: "PIR vs Sales Variance" }),
                template: new sap.m.Text({
                    text: {
                        path: "viewModel>pirVsSalesVariance",
                        formatter: function (value) {
                            if (value === null || value === undefined) {
                                return "0.00";
                            }
                            return (value >= 0 ? "+" : "") + value.toFixed(2);
                        }
                    },
                    wrapping: false
                }).bindProperty("class", {
                    path: "viewModel>pirVsSalesVariance",
                    formatter: function (value) {
                        return value > 0 ? "variancePositive" : (value < 0 ? "varianceNegative" : "");
                    }
                }),
                width: "10rem",
                hAlign: "End"
            });
            oTable.addColumn(oVarianceColumn);
            // Months of Supply column
            var oMOSColumn = new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Months of Supply" }),
                template: new sap.m.Text({
                    text: {
                        path: "viewModel>monthsOfSupply",
                        formatter: function (value) {
                            if (value === null || value === undefined) {
                                return "N/A";
                            }
                            return value.toFixed(2);
                        }
                    },
                    wrapping: false
                }).bindProperty("class", {
                    path: "viewModel>monthsOfSupply",
                    formatter: function (value) {
                        if (value === null || value === undefined) {
                            return "";
                        }
                        if (value < 1) {
                            return "mosLow";
                        } else if (value > 3) {
                            return "mosHigh";
                        }
                        return "mosNormal";
                    }
                }),
                width: "9rem",
                hAlign: "End"
            });
            oTable.addColumn(oMOSColumn);
            // Status Flag column
            var oStatusColumn = new sap.ui.table.Column({
                label: new sap.m.Label({ text: "Status" }),
                template: new sap.m.Text({
                    text: "{viewModel>statusFlag}",
                    wrapping: false
                }).bindProperty("class", {
                    path: "viewModel>statusFlag",
                    formatter: function (value) {
                        switch (value) {
                            case "Critical": return "statusCritical";
                            case "Low": return "statusLow";
                            case "OK": return "statusOK";
                            default: return "";
                        }
                    }
                }),
                width: "8rem",
                hAlign: "Center"
            });
            oTable.addColumn(oStatusColumn);
        },
        onClearFilters: function () {
            // Clear all filter inputs
            this.byId("materialFilter").removeAllTokens();
            this.byId("materialTypeFilter").setSelectedKeys([]);
            this.byId("dateRangeFilter").setValue("");
            this.byId("includePIR").setSelected(true);
            this.byId("includeSales").setSelected(true);
            this.byId("includeConsumption").setSelected(true);
            // Hide report
            this.getView().getModel("viewModel").setProperty("/reportVisible", false);
            this.getView().getModel("viewModel").setProperty("/reportData", []);
            MessageToast.show("Filters cleared");
        },
        _buildStockFiltersForMaterials: function (aMaterials) {
            var aFilters = [];

            if (aMaterials && aMaterials.length > 0) {
                // Create OR filters for each material
                var aMaterialFilters = aMaterials.map(function (sMaterial) {
                    return new Filter("Product", FilterOperator.EQ, sMaterial);
                });

                // Combine all material filters with OR logic
                aFilters.push(new Filter({
                    filters: aMaterialFilters,
                    and: false
                }));
            }

            return aFilters;
        },
        _loadStockDataForMaterials: function (aMaterials) {
            var that = this;
            return new Promise(function (resolve, reject) {
                if (!aMaterials || aMaterials.length === 0) {
                    console.warn("No materials provided for stock query");
                    resolve({});
                    return;
                }

                var oModel = that.getOwnerComponent().getModel("stockModel");
                if (!oModel) {
                    console.warn("Stock model not available. Using empty stock data.");
                    resolve({});
                    return;
                }

                // Build filters for materials
                var aFilters = that._buildStockFiltersForMaterials(aMaterials);

                oModel.read("/YY1_API_StockQuantityCurr(P_DisplayCurrency='INR')/Results", {
                    filters: aFilters,
                    success: function (oData) {
                        var aResults = oData.results || [];
                        console.log("Stock API returned:", aResults.length, "records");

                        // Create a map of Material -> Stock Quantity
                        var oStockMap = {};
                        aResults.forEach(function (oStockItem) {
                            var sMaterial = oStockItem.Product;
                            var nStockQty = parseFloat(oStockItem.MatlWrhsStkQtyInMatlBaseUnit || 0);

                            // If material already exists, sum the quantities (in case of multiple warehouse entries)
                            if (oStockMap[sMaterial]) {
                                oStockMap[sMaterial] += nStockQty;
                            } else {
                                oStockMap[sMaterial] = nStockQty;
                            }
                        });

                        console.log("Stock data mapped for", Object.keys(oStockMap).length, "materials");
                        resolve(oStockMap);
                    },
                    error: function (oError) {
                        console.error("Error loading stock data:", oError);
                        MessageToast.show("Stock data could not be loaded. Continuing with zero stock values.");
                        // Return empty object on error - materials will default to 0 stock
                        resolve({});
                    }
                });
            });
        },
        onMaterialTypeSelectionChange: function () {
            // Handle material type selection change if needed
        },
        onDateRangeChange: function () {
            // Handle date range change if needed
        },
        onExportToExcel: function () {
            MessageToast.show("Export to Excel functionality to be implemented");
            // TODO: Implement Excel export using sap.ui.export library
        },
        onRefresh: function () {
            this._loadInitialData();
            MessageToast.show("Data refreshed");
        }
    });
});
