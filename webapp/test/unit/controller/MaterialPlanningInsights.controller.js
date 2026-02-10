/*global QUnit*/

sap.ui.define([
	"materialplanninginsights/controller/MaterialPlanningInsights.controller"
], function (Controller) {
	"use strict";

	QUnit.module("MaterialPlanningInsights Controller");

	QUnit.test("I should test the MaterialPlanningInsights controller", function (assert) {
		var oAppController = new Controller();
		oAppController.onInit();
		assert.ok(oAppController);
	});

});
