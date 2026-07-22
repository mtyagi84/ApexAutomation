// function for ticking all check boxes
function check_uncheck_checkbox(pFieldname,isChecked) {
	if(isChecked) {
		$('input[name="'+pFieldname+'"]').each(function() { 
			this.checked = true; 
		});
	} else {
		$('input[name="'+pFieldname+'"]').each(function() {
			this.checked = false;
		});
	}
}

// function for checking date against system date
function checkDateVsSytemDate(pFieldname) {
var todayDate = new Date();

todayDate=todayDate.setHours(0,0,0,0);


var enteredDate=apex.item(pFieldname).getValue();

enteredDate=enteredDate.substr(3,2)+'/'+enteredDate.substr(0,2)+'/'+enteredDate.substr(6,4);

enteredDate = new Date(enteredDate);


if (Date.parse(enteredDate) >(todayDate) ){
	apex.message.alert ("Date cannot be greater than Todays Date");
	return false;
	}
}

function pageNotReady() {
apex.jQuery("#t_TreeNav").find("a:contains('.')").css("color","#fc6600");
}

// function to enable or disable a page item
function setUpdateFalse(p_pageItemname,p_itemType,p_EnableorDisable)
{
if  (p_itemType === 'T' && p_EnableorDisable ==='D') {
$( p_pageItemname ).addClass( "apex_disabled" );
$( p_pageItemname ).addClass( "apex-item-display-only" );
$( p_pageItemname ).addClass( "display_only" );
$( p_pageItemname ).attr("readonly", true); 
$( p_pageItemname ).attr("tabindex", -1); 
}
if  (p_itemType === 'B' && p_EnableorDisable ==='D') {
$( p_pageItemname ).addClass( "apex_disabled" );
$( p_pageItemname ).addClass( "display_only" );
$( p_pageItemname ).attr("readonly", true); 
$( p_pageItemname ).attr("tabindex", -1); 
}
}

// function to get selected record in GRID
/**
* @namespace var igUtil = {};
**/
var igUtil = {};

/**
* @function selectedPKs
* @example igUtil.selectedPKs("customers", "P10_CUSTOMER_IDS", "Please select at least one customer");
**/
igUtil.selectedPKs = function  (IGStaticId, returnPageItem, minSelectionMsg) {
  // Get the Interactive Grid View
  var gridView = apex.region(IGStaticId).widget().interactiveGrid("getViews").grid;
  // Get the currently seledcted/checked records from the IG view
  var records = gridView.getSelectedRecords();
  // Create Array of Primary Key Values (getRecordId) from the selected records
  var ids = records.map(function(r) { return gridView.model.getRecordId(r); } );
  // Populate APEX Page Item with the selected IDs delimited with a ':'
  apex.item(returnPageItem).setValue( ids.join(":") );

  // Log Debug Messages.
  apex.debug.info("IG Region Static ID: " +  IGStaticId);
  apex.debug.info("Return Page Item: " +  returnPageItem);
  apex.debug.info("Count Selected IDs: " +  ids.length);
  apex.debug.info("Selected IDs: " +  ids.join(":"));

  // If minSelectionMsg is populated then user must select at least one item.
  if (ids.length === 0 && minSelectionMsg) {
    // User did not select at least 1 record, so show the error message and return false.
    apex.message.clearErrors();
    apex.message.showErrors([
     {type:     "error",
      location: "page",
      message:  minSelectionMsg,
      unsafe:   false}]);
    return false;
  } else {
    // All good.
    return true;
  }
}

//******************************************************//
//function for setting buttons  -- universal toolbar 
//******************************************************//
function funENabalDisableToolBar (pAction)
{
//alert(pAction);
if ( pAction == 'A' )
   {
        $('#print').prop('disabled', true);
        $("#print").addClass("apex_disabled"); 

        $('#document').prop('disabled', true);
        $("#document").addClass("apex_disabled"); 
   }
if ( pAction == 'V' )
   {
        $('#print').prop('disabled', false);
        $("#print").removeClass("apex_disabled"); 

        $('#document').prop('disabled', true);
        $("#document").addClass("apex_disabled"); 
        
        $('#view').prop('disabled', true);
        $("#view").addClass("apex_disabled"); 

        $('#copy').prop('disabled', true);
        $("#copy").addClass("apex_disabled"); 

        $('#excel').prop('disabled', true);
        $("#excel").addClass("apex_disabled");

        $('#edit').prop('disabled', false);
        $("#edit").addClass("apex_disabled"); 

        $('#save').prop('disabled', true);
        $("#save").addClass("apex_disabled"); 

        $('#approve').prop('disabled', true);
        $("#approve").addClass("apex_disabled"); 

        $('#addmultiplerows').prop('disabled', true);
        $("#addmultiplerows").addClass("apex_disabled"); 

        $('#deleterows').prop('disabled', true);
        $("#deleterows").addClass("apex_disabled"); 
   }
if ( pAction == 'E' )
   {
        $('#print').prop('disabled', true);
        $("#print").addClass("apex_disabled"); 

        $('#document').prop('disabled', false);
        $("#document").removeClass("apex_disabled"); 
        
        $('#view').prop('disabled', true);
        $("#view").addClass("apex_disabled"); 

        $('#copy').prop('disabled', true);
        $("#copy").addClass("apex_disabled"); 

        $('#excel').prop('disabled', true);
        $("#excel").addClass("apex_disabled");

        $('#edit').prop('disabled', true);
        $("#edit").addClass("apex_disabled"); 

        $('#save').prop('disabled', false);
        $("#save").removeClass("apex_disabled"); 

        $('#approve').prop('disabled', false);
        $("#approve").removeClass("apex_disabled"); 

        $('#addmultiplerows').prop('disabled', false);
        $("#addmultiplerows").removeClass("apex_disabled"); 

        $('#deleterows').prop('disabled', false);
        $("#deleterows").removeClass("apex_disabled"); 
   }

if ( pAction == 'C' || pAction == 'X')
   {
        $('#print').prop('disabled', true);
        $("#print").addClass("apex_disabled"); 

        $('#document').prop('disabled', true);
        $("#document").addClass("apex_disabled"); 
        
        $('#view').prop('disabled', true);
        $("#view").addClass("apex_disabled"); 
        
        $('#edit').prop('disabled', true);
        $("#edit").addClass("apex_disabled"); 

        $('#copy').prop('disabled', true);
        $("#copy").addClass("apex_disabled"); 

        $('#excel').prop('disabled', true);
        $("#excel").addClass("apex_disabled");

        $('#save').prop('disabled', false);
        $("#save").removeClass("apex_disabled"); 

        $('#approve').prop('disabled', false);
        $("#approve").removeClass("apex_disabled"); 

        $('#addmultiplerows').prop('disabled', false);
        $("#addmultiplerows").removeClass("apex_disabled"); 

        $('#deleterows').prop('disabled', false);
        $("#deleterows").removeClass("apex_disabled"); 
   }
}

//*******************************************************//
// function for menu buttons access reights -- depending //
// on user rights -- enable or disable toolbar buttons   //
//*******************************************************//

function funMenuButtonsaccess()
{
    var accessRights = JSON.parse(apex.item('P0_ACCESS_RIGHTS').getValue());
    apex.debug.message(accessRights);
    console.log(accessRights)
    if ( accessRights.hasOwnProperty('Access') ){
      if (accessRights.Access["VF_ADDALLOWED"] == 'N'){
         $('#excel').prop('disabled', true);
         $("#excel").addClass("apex_disabled"); 
         $('#copy').prop('disabled', true);
         $("#copy").addClass("apex_disabled"); 
         $('#approve').prop('disabled', true);
         $("#approve").addClass("apex_disabled"); 
         $('#save').prop('disabled', true);
         $("#save").addClass("apex_disabled"); 
      }
      if (accessRights.Access["VF_EDITALLOWED"] == 'N'){
         $('#approve').prop('disabled', true);
         $("#approve").addClass("apex_disabled"); 
         $('#save').prop('disabled', true);
         $("#save").addClass("apex_disabled");
         $('#edit').prop('disabled', true);
         $("#edit").addClass("apex_disabled"); 
      }
      if (accessRights.Access["VF_POSTALLOWED"] == 'N'){
         $('#approve').prop('disabled', true);
         $("#approve").addClass("apex_disabled"); 
      }
      if (accessRights.Access["VF_VIEWALLOWED"] == 'N'){
         $('#view').prop('disabled', true);
         $("#view").addClass("apex_disabled"); 
      }
      if (accessRights.Access["VF_PRINTALLOWED"] == 'N'){
         $('#print').prop('disabled', true);
         $("#print").addClass("apex_disabled"); 
      }
      if (accessRights.Access["VF_ISEXCELALLOWED"] == 'N'){
         $('#excel').prop('disabled', true);
         $("#excel").addClass("apex_disabled"); 
      }
      if (accessRights.Access["VF_ISCOPYALLOWED"] == 'N'){
         $('#copy').prop('disabled', true);
         $("#copy").addClass("apex_disabled"); 
      }
      if (accessRights.Access["VF_ISAUTHALLOWED"] == 'N'){
         $('#approve').prop('disabled', true);
         $("#approve").addClass("apex_disabled"); 
      }

    }
    
}

/*Function for enable disable item using js */
function disable_item ( itemName )  
{ 
   $('#'+itemName).addClass('disabled_field')
   $('#'+itemName).addClass('display_only').attr('tabindex','-1'); 
   //$('#'+itemName).addClass('apex-item-display-only')  
   $('#'+itemName).addClass('apex_disabled')  
    
}
function enable_item ( itemName )  
{ 
   $('#'+itemName).removeClass('disabled_field').removeAttr('tabindex'); 
   $('#'+itemName).removeClass('apex_disabled')     
}

function disable_date_item ( itemName )  
{ 
   $('#'+itemName+'_input').addClass('disabled_date_field').attr('tabindex','-1'); 
   $('#'+itemName).addClass('display_only')  
   $('#'+itemName).children('.a-Button').hide() 
}

function disable_lov_item ( itemName )  
{ 
   
   $('#'+itemName+'_input').addClass('disabled_field').attr('tabindex','-1'); 
   $('#'+itemName).addClass('display_only')  
   $('#'+itemName).children('.a-Button').hide()
   $('#'+itemName+'_lov_btn' ).hide();
   //disable_item('#'+itemName+'_CONTAINER');
    $('#'+itemName+'_CONTAINER').addClass('apex_disabled').attr('tabindex','-1'); 
    $('#'+itemName+'_CONTAINER').addClass('oneOpacity');
    $('#'+itemName).addClass('disabled_field')  
   //disable_item(itemName+'_CONTAINER');
}




/*Function for displaying error on page item  */
function funShowError(presult){
const lArray = presult.split("//");

if ( lArray[1]){
     alertify.error(lArray[1]);
     apex.message.showErrors([
                                        {
                                            type:       "error",
                                            location:   ["inline" ],
                                            pageItem:   lArray[0],
                                            message:    lArray[1],
                                            unsafe:     false
                                        }]);
}
else {
    apex.message.clearErrors();
}
}